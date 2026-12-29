// Business rules with no Sheets and no React in them, so they are easy to test
// and will survive a move to Postgres unchanged.
import {
  LEAD_OPEN_STATUSES, PARTNERS, STAGES,
  type Application, type ChecklistItem, type Lead, type Snapshot, type Student, type StudentDocument,
} from "./constants";

/** Today in Sri Lanka as YYYY-MM-DD. Vercel's clock runs on UTC. */
export function todayInColombo(now = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Colombo", year: "numeric", month: "2-digit", day: "2-digit",
  }).format(now);
}

export const isIsoDate = (value: string) => /^\d{4}-\d{2}-\d{2}$/.test(value);
export const isExpired = (doc: Pick<StudentDocument, "expiryDate">, today: string) =>
  isIsoDate(doc.expiryDate) && doc.expiryDate < today;
const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

/** Still needs work from us. Rejected, refused and withdrawn applications do not. */
export const isOpen = (app: Pick<Application, "status">) =>
  app.status === "Active" || app.status === "On hold";
export const needsAttention = (doc: Pick<StudentDocument, "status">) =>
  doc.status === "Pending" || doc.status === "Rejected";

export type PlannedDocument = Pick<StudentDocument, "docType" | "status" | "driveLink" | "expiryDate">;

/**
 * The document list for a new application: the country's checklist, filled in
 * with files we already hold. Verified beats Received, then newest wins.
 * Expired files are not reused.
 */
export function planDocuments(
  country: string,
  checklists: ChecklistItem[],
  studentDocuments: StudentDocument[],
  today: string,
): PlannedDocument[] {
  const seen = new Set<string>();
  const planned: PlannedDocument[] = [];
  for (const item of checklists) {
    const key = item.docType.trim().toLowerCase();
    if (item.country !== country || !key || seen.has(key)) continue;
    seen.add(key);
    const [best] = studentDocuments
      .filter((d) => same(d.docType, item.docType))
      .filter((d) => (d.status === "Received" || d.status === "Verified") && !isExpired(d, today))
      .sort((a, b) =>
        a.status !== b.status
          ? a.status === "Verified" ? -1 : 1
          : b.updatedAt.localeCompare(a.updatedAt));
    planned.push({
      docType: item.docType.trim(),
      status: best?.status ?? "Pending",
      driveLink: best?.driveLink ?? "",
      expiryDate: best?.expiryDate ?? "",
    });
  }
  return planned;
}

export const LABELS: Record<string, string> = {
  name: "Name", email: "Email", phone: "Phone", ownerEmail: "Counsellor",
  university: "University", course: "Course", intake: "Intake", stage: "Stage",
  status: "Status", nextAction: "Next action", nextActionDate: "Next action date",
  partner: "Partner", partnerRef: "Partner reference", sharedAt: "Date shared",
  partnerLink: "Partner link", driveLink: "Drive link", expiryDate: "Expiry date",
  role: "Role", active: "Active", country: "Country", docType: "Document",
  source: "Source", referredBy: "Referred by", nextFollowUpDate: "Next follow-up", note: "Feedback",
};

/** "Stage: Preparing → Submitted; Intake: empty → Sept 2027". Empty if nothing changed. */
export function describeChanges(
  before: Record<string, string>,
  after: Record<string, string>,
): string {
  return Object.keys(after)
    .filter((key) => before[key] !== after[key])
    .map((key) => `${LABELS[key] ?? key}: ${before[key] || "empty"} → ${after[key] || "empty"}`)
    .join("; ");
}

export const isLeadOpen = (lead: Pick<Lead, "status">) =>
  (LEAD_OPEN_STATUSES as readonly string[]).includes(lead.status);

/** Open contacts by urgency, earliest first. A missing date counts as overdue so it is seen. */
export function groupLeads<L extends Pick<Lead, "status" | "ownerEmail" | "nextFollowUpDate">>(
  leads: L[], today: string, ownerEmail?: string,
) {
  const open = leads
    .filter((l) => isLeadOpen(l) && (!ownerEmail || same(l.ownerEmail, ownerEmail)))
    .sort((a, b) => a.nextFollowUpDate.localeCompare(b.nextFollowUpDate));
  return {
    overdue: open.filter((l) => !isIsoDate(l.nextFollowUpDate) || l.nextFollowUpDate < today),
    dueToday: open.filter((l) => l.nextFollowUpDate === today),
    upcoming: open.filter((l) => isIsoDate(l.nextFollowUpDate) && l.nextFollowUpDate > today),
  };
}

export function addDays(date: string, days: number): string {
  const next = new Date(`${date}T00:00:00Z`);
  next.setUTCDate(next.getUTCDate() + days);
  return next.toISOString().slice(0, 10);
}

/** Number for a wa.me link: country code, digits only. Local numbers become Sri Lankan. */
export function whatsappNumber(phone: string): string {
  const digits = phone.replace(/\D/g, "").replace(/^00/, "");
  if (/^0\d{9}$/.test(digits)) return `94${digits.slice(1)}`;
  if (/^[1-9]\d{8}$/.test(digits) && !phone.trim().startsWith("+")) return `94${digits}`;
  return /^[1-9]\d{9,14}$/.test(digits) ? digits : "";
}

export type LeadFilters = { q: string; status: string; source: string; country: string; owner: string };

export function filterLeads<L extends Pick<Lead, "name" | "phone" | "email" | "referredBy" | "status" | "source" | "country" | "ownerEmail">>(
  leads: L[], f: LeadFilters,
): L[] {
  const q = f.q.trim().toLowerCase();
  const digits = /^[\d\s()+-]+$/.test(q) ? q.replace(/\D/g, "").replace(/^(0|94)/, "") : "";
  return leads.filter((l) =>
    (!f.status || l.status === f.status) && (!f.source || l.source === f.source) &&
    (!f.country || l.country === f.country) && (!f.owner || same(l.ownerEmail, f.owner)) &&
    (!q || [l.name, l.phone, l.email, l.referredBy].some((v) => v.toLowerCase().includes(q)) ||
      (digits.length >= 3 && l.phone.replace(/\D/g, "").includes(digits))));
}

/** Same name and same phone. Phone alone is not enough: families share numbers. */
export function isSamePerson(
  a: { name: string; phone: string }, b: { name: string; phone: string },
): boolean {
  const digits = (phone: string) => phone.replace(/\D/g, "").slice(-9); // ignores +94 or 0
  return same(a.name, b.name) && digits(a.phone) === digits(b.phone);
}

export type FollowUp = { app: Application; student: Student };

export function buildDashboard(data: Snapshot, today: string, ownerEmail?: string) {
  const students = new Map(
    data.students
      .filter((s) => !ownerEmail || same(s.ownerEmail, ownerEmail))
      .map((s) => [s.id, s]),
  );
  const open: FollowUp[] = [];
  for (const app of data.applications) {
    const student = students.get(app.studentId);
    if (student && isOpen(app)) open.push({ app, student });
  }
  const dated = open
    .filter(({ app }) => isIsoDate(app.nextActionDate))
    .sort((a, b) => a.app.nextActionDate.localeCompare(b.app.nextActionDate));

  const waiting = new Map<string, StudentDocument[]>();
  for (const doc of data.documents) {
    if (!needsAttention(doc)) continue;
    waiting.set(doc.applicationId, [...(waiting.get(doc.applicationId) ?? []), doc]);
  }
  // Counts include any unexpected value typed into the Sheet, so totals always add up.
  const countBy = (field: "stage" | "partner", known: readonly string[]) => {
    const counts = new Map<string, number>(known.map((k) => [k, 0]));
    for (const { app } of open) {
      const value = app[field] || "Not set";
      counts.set(value, (counts.get(value) ?? 0) + 1);
    }
    return [...counts].map(([label, count]) => ({ label, count }));
  };

  return {
    openCount: open.length,
    overdue: dated.filter(({ app }) => app.nextActionDate < today),
    dueToday: dated.filter(({ app }) => app.nextActionDate === today),
    noDate: open.filter(({ app }) => app.status === "Active" && app.stage !== "Success" && !isIsoDate(app.nextActionDate)),
    pendingDocuments: open
      .map((item) => ({ ...item, documents: waiting.get(item.app.id) ?? [] }))
      .filter((item) => item.documents.length > 0)
      .sort((a, b) => b.documents.length - a.documents.length),
    byStage: countBy("stage", STAGES),
    byPartner: countBy("partner", PARTNERS),
  };
}

export type StudentFilters = {
  q?: string; country?: string; stage?: string; partner?: string; owner?: string;
};

/** Country, stage and partner must all match on the same application. */
export function filterStudents(data: Snapshot, filters: StudentFilters) {
  const byStudent = new Map<string, Application[]>();
  for (const app of data.applications) {
    byStudent.set(app.studentId, [...(byStudent.get(app.studentId) ?? []), app]);
  }
  const q = filters.q?.trim().toLowerCase() ?? "";
  const qDigits = q.replace(/\D/g, "");
  return data.students
    .map((student) => ({ student, applications: byStudent.get(student.id) ?? [] }))
    .filter(({ student, applications }) => {
      if (filters.owner && !same(student.ownerEmail, filters.owner)) return false;
      if (filters.country || filters.stage || filters.partner) {
        const hit = applications.some(
          (a) =>
            (!filters.country || a.country === filters.country) &&
            (!filters.stage || a.stage === filters.stage) &&
            (!filters.partner || a.partner === filters.partner),
        );
        if (!hit) return false;
      }
      if (!q) return true;
      if (qDigits.length >= 4 && /^[\d\s()+-]+$/.test(q) &&
          student.phone.replace(/\D/g, "").includes(qDigits)) return true;
      return [
        student.name, student.email, student.phone,
        ...applications.flatMap((a) => [a.university, a.course, a.partnerRef]),
      ].some((value) => value.toLowerCase().includes(q));
    })
    .sort((a, b) => a.student.name.localeCompare(b.student.name));
}

/** "2027-01-05" → "5 Jan 2027". Anything unexpected is shown exactly as typed. */
export function formatDate(value: string): string {
  if (!isIsoDate(value)) return value;
  const date = new Date(`${value}T00:00:00Z`);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }).format(date);
}

export function formatDateTime(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Colombo" }).format(date);
}
