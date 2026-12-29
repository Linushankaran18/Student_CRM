import type { Application, Lead, Student, User } from "@/lib/constants";
import { COUNTRIES, LEAD_SOURCES, PARTNERS, STAGES, STATUSES } from "@/lib/constants";
import { isIsoDate } from "@/lib/logic";
import type { StaffUser } from "@/lib/staff";
import { Field, Select } from "./ui";

export function ownerOptions(users: User[], staff?: StaffUser) {
  const options = new Map<string, string>();
  if (staff) options.set(staff.email, staff.name);
  for (const user of users) {
    if (user.active.trim().toUpperCase() === "TRUE") options.set(user.email.trim().toLowerCase(), user.name || user.email);
  }
  return [...options].map(([value, label]) => ({ value, label }));
}

export function StudentFields({ student, owners, defaultOwner }: {
  student?: Pick<Student, "name" | "phone" | "email" | "ownerEmail">; owners: { value: string; label: string }[]; defaultOwner?: string;
}) {
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <Field label="Full name" name="name" required maxLength={120} defaultValue={student?.name} autoComplete="off" />
      <Field label="Phone" hint="WhatsApp if possible" name="phone" type="tel" required maxLength={30} defaultValue={student?.phone} autoComplete="off" />
      <Field label="Email" hint="optional" name="email" type="email" defaultValue={student?.email} autoComplete="off" />
      <Select label="Counsellor" name="ownerEmail" required options={owners}
        defaultValue={student?.ownerEmail.trim().toLowerCase() ?? defaultOwner} />
    </div>
  );
}

export function LeadFields({ lead }: { lead?: Lead }) {
  return (
    <div className="mt-4 grid gap-4 sm:grid-cols-3">
      <Select label="Came from" name="source" required options={LEAD_SOURCES} defaultValue={lead?.source || "Known contact"} />
      <Field label="Referred by" hint="optional" name="referredBy" maxLength={120} defaultValue={lead?.referredBy} />
      <Select label="Country of interest" name="country" options={COUNTRIES} placeholder="Not sure yet" defaultValue={lead?.country} />
    </div>
  );
}

export function NewApplicationFields({ country }: { country?: string }) {
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <Select label="Country" name="country" required options={COUNTRIES} defaultValue={country} />
      <Select label="Partner" name="partner" required options={PARTNERS} defaultValue="Direct" />
      <Field label="University" hint="if known" name="university" maxLength={200} />
      <Field label="Course" hint="if known" name="course" maxLength={200} />
      <Field label="Intake" name="intake" maxLength={60} placeholder="September 2027" />
      <Field label="Next action date" name="nextActionDate" type="date" />
      <div className="sm:col-span-2">
        <Field label="Next action" name="nextAction" maxLength={300} placeholder="Call to collect transcripts" />
      </div>
    </div>
  );
}

const dateValue = (value: string) => (isIsoDate(value) ? value : "");

export function ApplicationFields({ app }: { app: Application }) {
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <Select label="Stage" name="stage" required options={STAGES} defaultValue={app.stage} />
      <Select label="Status" name="status" required options={STATUSES} defaultValue={app.status} />
      <Field label="Next action" name="nextAction" maxLength={300} defaultValue={app.nextAction} />
      <Field label="Next action date" name="nextActionDate" type="date" defaultValue={dateValue(app.nextActionDate)} />
      <Field label="University" name="university" maxLength={200} defaultValue={app.university} />
      <Field label="Course" name="course" maxLength={200} defaultValue={app.course} />
      <Field label="Intake" name="intake" maxLength={60} defaultValue={app.intake} />
      <Select label="Partner" name="partner" required options={PARTNERS} defaultValue={app.partner} />
      <Field label="Partner reference" name="partnerRef" maxLength={100} defaultValue={app.partnerRef} />
      <Field label="Date shared with partner" name="sharedAt" type="date" defaultValue={dateValue(app.sharedAt)} />
      <div className="sm:col-span-2">
        <Field label="Link in partner's portal" hint="https only" name="partnerLink" type="url" maxLength={2000}
          defaultValue={app.partnerLink} placeholder="https://" />
      </div>
    </div>
  );
}
