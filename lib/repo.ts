// The ONLY file that knows data lives in Google Sheets. To move to Postgres,
// rewrite this file and keep the exported function names the same.
import "server-only";
import { createHash, randomUUID } from "node:crypto";
import { cache } from "react";
import { JWT } from "google-auth-library";
import {
  COLUMNS, LEAD_MOVED, type Activity, type Row, type Snapshot, type Student, type Tab,
} from "./constants";
import { DEFAULT_CHECKLISTS } from "./default-checklists";
import { demoMode } from "./demo";
import { AppError } from "./errors";
import { describeChanges, isIsoDate, isSamePerson, planDocuments, todayInColombo } from "./logic";
import type {
  ApplicationEdit, DocumentEdit, FollowUpInput, LeadInput, NewApplicationInput, NewLeadInput, NewUserInput, StudentInput, UserEdit,
} from "./schemas";

// ---------------------------------------------------------------- connection

const MAX_ATTEMPTS = 4;
const MAX_WAIT_MS = 8_000;

class SheetsError extends Error {
  constructor(message: string, readonly retryable: boolean) {
    super(message);
    this.name = "SheetsError";
  }
}

function env(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`Missing environment variable ${name}. See .env.example.`);
  return value;
}

let client: JWT | undefined;
function googleClient(): JWT {
  client ??= new JWT({
    email: env("GOOGLE_SERVICE_ACCOUNT_EMAIL"),
    // Hosting dashboards often store line breaks as the two characters \n.
    key: env("GOOGLE_PRIVATE_KEY").replace(/\\n/g, "\n"),
    scopes: ["https://www.googleapis.com/auth/spreadsheets"],
    transporterOptions: { fetchImplementation: (...args) => fetch(...args) },
  });
  return client;
}

/** One request to the Sheets API, with no retry. */
async function call<T>(path: string, body?: unknown): Promise<T> {
  const demo = demoMode();
  const send = demo ? (await import("./demo-sheet")).demoFetch : fetch;
  const token = demo ? "" : (await googleClient().getAccessToken()).token;
  const sheetId = demo ? "demo" : env("GOOGLE_SHEET_ID");
  const url = `https://sheets.googleapis.com/v4/spreadsheets/${sheetId}${path}`;
  let response: Response;
  try {
    response = await send(url, {
      method: body === undefined ? "GET" : "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
      cache: "no-store",
      signal: AbortSignal.timeout(20_000),
    });
  } catch (error) {
    throw new SheetsError(`Could not reach Google Sheets: ${String(error)}`, true);
  }
  if (!response.ok) {
    const detail = (await response.text()).slice(0, 300);
    throw new SheetsError(
      `Google Sheets answered ${response.status}: ${detail}`,
      response.status === 429 || response.status >= 500,
    );
  }
  return (await response.json()) as T;
}

/** Wait 1s, 2s, 4s... plus a random bit, so waiting requests do not all return at once. */
async function backOff(attempt: number, error: unknown): Promise<void> {
  if (!(error instanceof SheetsError) || !error.retryable) throw error;
  if (attempt >= MAX_ATTEMPTS - 1) {
    console.error(error);
    throw new AppError("Google Sheets is busy or unreachable. Wait a minute, then reload to check before trying again.");
  }
  const wait = Math.min(1000 * 2 ** attempt + Math.random() * 1000, MAX_WAIT_MS);
  await new Promise((resolve) => setTimeout(resolve, wait));
}

async function retry<T>(work: () => Promise<T>): Promise<T> {
  for (let attempt = 0; ; attempt++) {
    try {
      return await work();
    } catch (error) {
      await backOff(attempt, error);
    }
  }
}

// Saves in this server process happen one at a time. Vercel can run several
// processes, so this narrows the gap between checking and writing; it does not
// close it. Closing it needs a real database transaction (see README).
let queue: Promise<unknown> = Promise.resolve();
function oneAtATime<T>(work: () => Promise<T>): Promise<T> {
  const result = queue.then(work, work);
  queue = result.catch(() => undefined);
  return result;
}

// ---------------------------------------------------------------------- rows

const lastColumn = (tab: Tab) => String.fromCharCode(64 + COLUMNS[tab].length);
const wholeTab = (tab: Tab) => `${tab}!A:${lastColumn(tab)}`;
const toCells = <T extends Tab>(tab: T, row: Row<T>): string[] =>
  COLUMNS[tab].map((column) => (row as Record<string, string>)[column] ?? "");

function toRow<T extends Tab>(tab: T, cells: unknown[]): Row<T> {
  // Google leaves out empty cells at the end of a row, so fill the gaps.
  return Object.fromEntries(
    COLUMNS[tab].map((column, i) => [column, String(cells[i] ?? "")]),
  ) as Row<T>;
}

/** What makes a row unique. Most tabs have an id. */
function keyOf(tab: Tab, row: Record<string, string>): string {
  if (tab === "Users") return row.email.trim().toLowerCase();
  if (tab === "Checklists") {
    return row.country || row.docType
      ? `${row.country}|${row.docType}`.trim().toLowerCase()
      : "";
  }
  return row.id;
}

async function readRaw(tabs: Tab[]): Promise<string[][][]> {
  const query = tabs.map((tab) => `ranges=${encodeURIComponent(wholeTab(tab))}`).join("&");
  const data = await call<{ valueRanges: { values?: string[][] }[] }>(`/values:batchGet?${query}`);
  return tabs.map((tab, i) => {
    const rows = data.valueRanges[i]?.values ?? [];
    // If someone moves a column, stop. Carrying on would save data under the wrong heading.
    if (COLUMNS[tab].some((column, c) => String(rows[0]?.[c] ?? "").trim() !== column)) {
      throw new AppError(
        `The header row of the "${tab}" tab is not what the CRM expects. It should be: ${COLUMNS[tab].join(", ")}`,
      );
    }
    return rows;
  });
}

const parse = <T extends Tab>(tab: T, raw: string[][]): Row<T>[] =>
  raw.slice(1).map((cells) => toRow(tab, cells)).filter((row) => keyOf(tab, row) !== "");

/**
 * Add rows. A lost reply does not tell us whether Google saved them, so before
 * trying again we look for our own ids. That makes a repeat harmless.
 */
async function append<T extends Tab>(tab: T, rows: Row<T>[]): Promise<void> {
  if (rows.length === 0) return;
  let uncertain = false;
  await retry(async () => {
    if (uncertain) {
      const saved = new Set(parse(tab, (await readRaw([tab]))[0]).map((row) => keyOf(tab, row)));
      rows = rows.filter((row) => !saved.has(keyOf(tab, row)));
      if (rows.length === 0) return;
    }
    uncertain = true;
    await call(
      `/values/${encodeURIComponent(wholeTab(tab))}:append?valueInputOption=RAW&insertDataOption=INSERT_ROWS`,
      { values: rows.map((row) => toCells(tab, row)) },
    );
  });
}

/**
 * Change one row. Each attempt reads the tab again and finds the row by its
 * key, because rows move when someone sorts or deletes in the Sheet.
 * Returns the row before and after, or null when nothing needed changing.
 */
async function updateRow<T extends Tab>(
  tab: T,
  key: string,
  expectedVersion: string | null,
  change: (row: Row<T>, all: Row<T>[]) => Row<T>,
): Promise<{ before: Row<T>; after: Row<T> } | null> {
  let attempted: { before: Row<T>; after: Row<T> } | undefined;
  return retry(async () => {
    const [raw] = await readRaw([tab]);
    const all = raw.map((cells) => toRow(tab, cells));
    const matches = all.flatMap((row, i) => (i > 0 && keyOf(tab, row) === key ? [i] : []));

    if (attempted) {
      // Our previous try may have worked even though the reply was lost.
      const target = JSON.stringify(toCells(tab, attempted.after));
      const cleared = keyOf(tab, attempted.after) === "" && matches.length === 0;
      if (cleared || matches.some((i) => JSON.stringify(toCells(tab, all[i])) === target)) {
        return attempted;
      }
    }
    if (matches.length === 0) {
      throw new AppError("This record is no longer in the Sheet. Reload the page.", true);
    }
    if (matches.length > 1) {
      throw new AppError(`The "${tab}" tab has two rows with the same key. Ask an admin to remove the duplicate.`);
    }
    const index = matches[0];
    const before = all[index];
    if (expectedVersion !== null && versionOf(before) !== expectedVersion) {
      throw new AppError(
        "Someone else changed this since you opened the page. Nothing was saved. Reload to see their version, then make your change again.",
        true,
      );
    }
    const after = change(before, all.slice(1));
    if (describeChanges(before, after) === "") return null;

    attempted = { before, after };
    const rowNumber = index + 1;
    await call("/values:batchUpdate", {
      valueInputOption: "RAW",
      data: [{
        range: `${tab}!A${rowNumber}:${lastColumn(tab)}${rowNumber}`,
        values: [toCells(tab, after)],
      }],
    });
    return attempted;
  });
}

/**
 * The value a form sends back to prove it was looking at the latest data.
 * Applications and Documents use updatedAt. Students and Users have no such
 * column, so they use a fingerprint of the whole row.
 */
export function versionOf(row: object): string {
  if ("updatedAt" in row && row.updatedAt) return String(row.updatedAt);
  return createHash("sha256").update(JSON.stringify(row)).digest("hex").slice(0, 24);
}

// ------------------------------------------------------------------- reading

async function readSnapshot(): Promise<Snapshot> {
  const tabs = ["Students", "Applications", "Documents", "Checklists", "Users", "Leads"] as const;
  const raw = await retry(() => readRaw([...tabs]));
  return {
    students: parse("Students", raw[0]),
    applications: parse("Applications", raw[1]),
    documents: parse("Documents", raw[2]),
    checklists: parse("Checklists", raw[3]),
    users: parse("Users", raw[4]),
    leads: parse("Leads", raw[5]),
  };
}

/** Everything except history, in one request, shared by all parts of one page load. */
export const getSnapshot = cache(readSnapshot);

const AUTOMATIC_NOTE = /^(Contact added \(|Contact details\. |Status: )/;

// logFollowUp adds the changed fields as a last line. The history shows it; a summary should not.
const CHANGES_LINE = /\n(Status|Next action|Next follow-up): [^\n]*$/;

/** The last thing staff wrote about each contact, keyed by contact id. */
export async function getLatestFeedback(): Promise<Map<string, string>> {
  const [raw] = await retry(() => readRaw(["Activities"]));
  const latest = new Map<string, Activity>();
  for (const activity of parse("Activities", raw)) {
    if (AUTOMATIC_NOTE.test(activity.note)) continue;
    const current = latest.get(activity.studentId);
    if (!current || activity.at > current.at) latest.set(activity.studentId, activity);
  }
  return new Map([...latest].map(([id, activity]) => [id, activity.note.replace(CHANGES_LINE, "")]));
}

/** Newest first. */
export async function getActivities(studentId: string): Promise<Activity[]> {
  const [raw] = await retry(() => readRaw(["Activities"]));
  return parse("Activities", raw)
    .filter((activity) => activity.studentId === studentId)
    .sort((a, b) => b.at.localeCompare(a.at));
}

// -------------------------------------------------------------------- saving

/** `logged: false` means the change was saved but its history entry was not. */
export type SaveResult = { id: string; logged: boolean; changed: boolean };

async function log(
  by: string,
  note: string,
  studentId = "",
  applicationId = "",
): Promise<boolean> {
  try {
    await append("Activities", [{
      id: randomUUID(), studentId, applicationId, note, byEmail: by, at: new Date().toISOString(),
    }]);
    return true;
  } catch (error) {
    // The change itself is already saved, so do not report it as failed.
    console.error("History entry not written", error);
    return false;
  }
}

function assertOwner(snapshot: Snapshot, ownerEmail: string, by: string) {
  const known = snapshot.users.some(
    (u) => u.email.trim().toLowerCase() === ownerEmail && isActive(u),
  );
  if (!known && ownerEmail !== by) throw new AppError("Choose an active member of staff as counsellor.");
}
const isActive = (user: Row<"Users">) => user.active.trim().toUpperCase() === "TRUE";

function assertEmailFree(students: Student[], email: string, exceptId?: string) {
  const clash = students.find(
    (s) => email !== "" && s.id !== exceptId && s.email.trim().toLowerCase() === email,
  );
  if (clash) throw new AppError(`${clash.name} already uses this email. Open their profile and add an application there.`);
}

function buildApplication(studentId: string, input: NewApplicationInput, snapshot: Snapshot) {
  const updatedAt = new Date().toISOString();
  const application: Row<"Applications"> = {
    id: randomUUID(), studentId, ...input, stage: "Enrolled", status: "Active",
    updatedAt, partnerRef: "", sharedAt: "", partnerLink: "",
  };
  const documents = planDocuments(
    input.country,
    snapshot.checklists,
    snapshot.documents.filter((d) => d.studentId === studentId),
    todayInColombo(),
  ).map((doc) => ({ id: randomUUID(), studentId, applicationId: application.id, ...doc, updatedAt }));
  const reused = documents.filter((d) => d.status !== "Pending").length;
  const note =
    `Application added: ${input.country}${input.university ? `, ${input.university}` : ""}` +
    ` via ${input.partner}. ${documents.length} checklist documents, ${reused} reused.`;
  return { application, documents, note };
}

export function createStudent(
  student: StudentInput,
  first: NewApplicationInput,
  by: string,
): Promise<SaveResult> {
  return oneAtATime(async () => {
    const snapshot = await readSnapshot();
    assertEmailFree(snapshot.students, student.email);
    assertOwner(snapshot, student.ownerEmail, by);
    const id = randomUUID();
    const { application, documents, note } = buildApplication(id, first, snapshot);
    // The student goes last. If an earlier step fails, no half-made student
    // appears on screen, and it is safe to submit the form again.
    await append("Documents", documents);
    await append("Applications", [application]);
    await append("Students", [{ id, ...student, createdAt: new Date().toISOString() }]);
    const logged = await log(by, `Student added. ${note}`, id, application.id);
    return { id, logged, changed: true };
  });
}

export function createApplication(
  studentId: string,
  input: NewApplicationInput,
  by: string,
): Promise<SaveResult> {
  return oneAtATime(async () => {
    const snapshot = await readSnapshot();
    if (!snapshot.students.some((s) => s.id === studentId)) throw new AppError("Student not found.");
    const { application, documents, note } = buildApplication(studentId, input, snapshot);
    await append("Documents", documents);
    await append("Applications", [application]);
    const logged = await log(by, note, studentId, application.id);
    return { id: application.id, logged, changed: true };
  });
}

export function updateStudent(
  id: string, version: string, edit: StudentInput, by: string,
): Promise<SaveResult> {
  return oneAtATime(async () => {
    const snapshot = await readSnapshot();
    const current = snapshot.students.find((s) => s.id === id);
    if (current && current.ownerEmail.trim().toLowerCase() !== edit.ownerEmail) {
      assertOwner(snapshot, edit.ownerEmail, by);
    }
    const saved = await updateRow("Students", id, version, (row, all) => {
      assertEmailFree(all, edit.email, id);
      return { ...row, ...edit };
    });
    if (!saved) return { id, logged: true, changed: false };
    const logged = await log(by, `Student details. ${describeChanges(saved.before, saved.after)}`, id);
    return { id, logged, changed: true };
  });
}

/** Sets a fresh updatedAt, but only if something else really changed. */
function stamp<R extends { updatedAt: string }>(row: R, edit: Partial<R>): R {
  const next = { ...row, ...edit };
  return describeChanges(row, next) === "" ? row : { ...next, updatedAt: new Date().toISOString() };
}
const withoutStamp = <R extends { updatedAt: string }>(row: R) => ({ ...row, updatedAt: "" });

export function updateApplication(
  id: string, version: string, edit: ApplicationEdit, by: string,
): Promise<SaveResult> {
  return oneAtATime(async () => {
    const saved = await updateRow("Applications", id, version, (row) => stamp(row, edit));
    if (!saved) return { id, logged: true, changed: false };
    const { before, after } = saved;
    const logged = await log(
      by,
      `${after.country} application. ${describeChanges(withoutStamp(before), withoutStamp(after))}`,
      after.studentId, id,
    );
    return { id, logged, changed: true };
  });
}

export function updateDocument(
  id: string, version: string, edit: DocumentEdit, by: string,
): Promise<SaveResult> {
  return oneAtATime(async () => {
    const saved = await updateRow("Documents", id, version, (row) => stamp(row, edit));
    if (!saved) return { id, logged: true, changed: false };
    const { before, after } = saved;
    const logged = await log(
      by,
      `${after.docType}. ${describeChanges(withoutStamp(before), withoutStamp(after))}`,
      after.studentId, after.applicationId,
    );
    return { id, logged, changed: true };
  });
}

export function addDocument(applicationId: string, docType: string, by: string): Promise<SaveResult> {
  return oneAtATime(async () => {
    const snapshot = await readSnapshot();
    const app = snapshot.applications.find((a) => a.id === applicationId);
    if (!app) throw new AppError("Application not found.");
    const exists = snapshot.documents.some(
      (d) => d.applicationId === applicationId && d.docType.trim().toLowerCase() === docType.toLowerCase(),
    );
    if (exists) throw new AppError(`${docType} is already on this application.`);
    const id = randomUUID();
    await append("Documents", [{
      id, studentId: app.studentId, applicationId, docType, status: "Pending",
      driveLink: "", expiryDate: "", updatedAt: new Date().toISOString(),
    }]);
    const logged = await log(by, `Document added to ${app.country} application: ${docType}`, app.studentId, applicationId);
    return { id, logged, changed: true };
  });
}

export function addNote(studentId: string, applicationId: string, note: string, by: string): Promise<SaveResult> {
  return oneAtATime(async () => {
    const snapshot = await readSnapshot();
    if (!snapshot.students.some((s) => s.id === studentId)) throw new AppError("Student not found.");
    if (applicationId && !snapshot.applications.some((a) => a.id === applicationId && a.studentId === studentId)) {
      throw new AppError("That application does not belong to this student.");
    }
    const id = randomUUID();
    await append("Activities", [{
      id, studentId, applicationId, note, byEmail: by, at: new Date().toISOString(),
    }]);
    return { id, logged: true, changed: true };
  });
}

export function createLead(input: NewLeadInput, by: string): Promise<SaveResult> {
  return oneAtATime(async () => {
    const snapshot = await readSnapshot();
    if (snapshot.students.some((s) => isSamePerson(s, input))) {
      throw new AppError(`${input.name} is already in Students.`);
    }
    if (snapshot.leads.some((l) => isSamePerson(l, input))) {
      throw new AppError(`${input.name} is already in Follow-ups. Search for them there.`);
    }
    assertOwner(snapshot, input.ownerEmail, by);
    const id = randomUUID();
    const at = new Date().toISOString();
    await append("Leads", [{ id, ...input, status: "New", createdAt: at, updatedAt: at }]);
    const logged = await log(by, `Contact added (${input.source}). Next follow-up: ${input.nextFollowUpDate}`, id);
    return { id, logged, changed: true };
  });
}

function assertNotMoved(lead: Row<"Leads">) {
  if (lead.status === LEAD_MOVED) throw new AppError("This contact is already a student. Make changes on their profile.");
}

export function updateLead(id: string, version: string, edit: LeadInput, by: string): Promise<SaveResult> {
  return oneAtATime(async () => {
    const snapshot = await readSnapshot();
    const current = snapshot.leads.find((l) => l.id === id);
    if (current && current.ownerEmail.trim().toLowerCase() !== edit.ownerEmail) {
      assertOwner(snapshot, edit.ownerEmail, by);
    }
    const saved = await updateRow("Leads", id, version, (row) => {
      assertNotMoved(row);
      return stamp(row, edit);
    });
    if (!saved) return { id, logged: true, changed: false };
    const logged = await log(
      by, `Contact details. ${describeChanges(withoutStamp(saved.before), withoutStamp(saved.after))}`, id,
    );
    return { id, logged, changed: true };
  });
}

/** Records a conversation and sets the next date in one save. */
export function logFollowUp(id: string, version: string, input: FollowUpInput, by: string): Promise<SaveResult> {
  return oneAtATime(async () => {
    const { note, ...edit } = input;
    const saved = await updateRow("Leads", id, version, (row) => {
      assertNotMoved(row);
      // Always a new updatedAt: talking to someone counts, even if nothing else changed.
      return { ...row, ...edit, updatedAt: new Date().toISOString() };
    });
    const changes = saved && describeChanges(withoutStamp(saved.before), withoutStamp(saved.after));
    const logged = await log(by, changes ? `${note}\n${changes}` : note, id);
    return { id, logged, changed: true };
  });
}

/** Moves a card on the board. The follow-up date stays, so an overdue contact stays overdue. */
export function setLeadStatus(id: string, version: string, status: string, by: string): Promise<SaveResult> {
  return oneAtATime(async () => {
    const saved = await updateRow("Leads", id, version, (row) => {
      assertNotMoved(row);
      if (!isIsoDate(row.nextFollowUpDate)) {
        throw new AppError("This contact has no follow-up date. Add feedback and choose one.");
      }
      return stamp(row, { status });
    });
    if (!saved) return { id, logged: true, changed: false };
    const logged = await log(by, describeChanges(withoutStamp(saved.before), withoutStamp(saved.after)), id);
    return { id, logged, changed: true };
  });
}

/**
 * Turns an eligible contact into a student. The student keeps the contact's id.
 * That one id links the two records, and brings the whole history along.
 */
export function moveLeadToStudents(
  id: string, version: string, student: StudentInput, first: NewApplicationInput, by: string,
): Promise<SaveResult> {
  return oneAtATime(async () => {
    const snapshot = await readSnapshot();
    const lead = snapshot.leads.find((l) => l.id === id);
    if (!lead) throw new AppError("Contact not found.");
    assertNotMoved(lead);
    if (versionOf(lead) !== version) {
      throw new AppError("Someone else changed this contact. Nothing was saved. Reload the page and try again.", true);
    }
    if (lead.status !== "Eligible") throw new AppError("Set the status to Eligible before moving this contact.");

    // Each part is skipped if an earlier, interrupted try already saved it.
    let note = "";
    let applicationId = snapshot.applications.find((a) => a.studentId === id)?.id ?? "";
    if (!snapshot.students.some((s) => s.id === id)) {
      assertEmailFree(snapshot.students, student.email);
      assertOwner(snapshot, student.ownerEmail, by);
      if (!applicationId) {
        const built = buildApplication(id, first, snapshot);
        await append("Documents", built.documents);
        await append("Applications", [built.application]);
        applicationId = built.application.id;
        note = built.note;
      }
      await append("Students", [{ id, ...student, createdAt: new Date().toISOString() }]);
    }
    await updateRow("Leads", id, version, (row) =>
      stamp(row, { status: LEAD_MOVED, nextAction: "", nextFollowUpDate: "" }));
    const logged = await log(by, `Moved from Follow-ups to Students. ${note}`.trim(), id, applicationId);
    return { id, logged, changed: true };
  });
}

export function addChecklistItem(country: string, docType: string, by: string): Promise<SaveResult> {
  return oneAtATime(async () => {
    const { checklists } = await readSnapshot();
    const key = keyOf("Checklists", { country, docType });
    if (checklists.some((c) => keyOf("Checklists", c) === key)) {
      throw new AppError(`${docType} is already on the ${country} checklist.`);
    }
    await append("Checklists", [{ country, docType }]);
    const logged = await log(by, `Checklist for ${country}: added ${docType}`);
    return { id: key, logged, changed: true };
  });
}

/** Blanks the row instead of deleting it, so no other row moves. Blank rows are skipped on reading. */
export function removeChecklistItem(country: string, docType: string, by: string): Promise<SaveResult> {
  return oneAtATime(async () => {
    const key = keyOf("Checklists", { country, docType });
    await updateRow("Checklists", key, null, () => ({ country: "", docType: "" }));
    const logged = await log(by, `Checklist for ${country}: removed ${docType}`);
    return { id: key, logged, changed: true };
  });
}

export function addUser(input: NewUserInput, by: string): Promise<SaveResult> {
  return oneAtATime(async () => {
    const { users } = await readSnapshot();
    if (users.some((u) => keyOf("Users", u) === input.email)) {
      throw new AppError("That email is already on the staff list.");
    }
    await append("Users", [{ ...input, active: "TRUE" }]);
    const logged = await log(by, `Staff added: ${input.email} (${input.role})`);
    return { id: input.email, logged, changed: true };
  });
}

export function updateUser(email: string, version: string, edit: UserEdit, by: string): Promise<SaveResult> {
  return oneAtATime(async () => {
    if (email === by && (edit.role !== "admin" || edit.active !== "TRUE")) {
      throw new AppError("You cannot remove your own admin access. Ask another admin.");
    }
    const saved = await updateRow("Users", email, version, (row) => ({ ...row, ...edit }));
    if (!saved) return { id: email, logged: true, changed: false };
    const logged = await log(by, `Staff ${email}. ${describeChanges(saved.before, saved.after)}`);
    return { id: email, logged, changed: true };
  });
}

// --------------------------------------------------------------- first setup

/** Creates missing tabs and headers. Never changes a tab that already has content. */
export async function setupSheet(adminEmails: string[]): Promise<string[]> {
  const done: string[] = [];
  const tabs = Object.keys(COLUMNS) as Tab[];
  const listTabs = () =>
    retry(() => call<{ sheets: { properties: { sheetId: number; title: string } }[] }>(
      "?fields=sheets.properties(sheetId,title)",
    ));

  const existing = new Set((await listTabs()).sheets.map((s) => s.properties.title));
  const missing = tabs.filter((tab) => !existing.has(tab));
  if (missing.length > 0) {
    await call(":batchUpdate", {
      requests: missing.map((title) => ({
        addSheet: { properties: { title, gridProperties: { frozenRowCount: 1 } } },
      })),
    });
    // Format new tabs as plain text, so dates typed by hand are not reformatted.
    const created = (await listTabs()).sheets.filter((s) => missing.includes(s.properties.title as Tab));
    await call(":batchUpdate", {
      requests: created.map((s) => ({
        repeatCell: {
          range: { sheetId: s.properties.sheetId },
          cell: { userEnteredFormat: { numberFormat: { type: "TEXT" } } },
          fields: "userEnteredFormat.numberFormat",
        },
      })),
    });
    done.push(`Created tabs: ${missing.join(", ")}`);
  }

  const query = tabs.map((tab) => `ranges=${encodeURIComponent(wholeTab(tab))}`).join("&");
  const { valueRanges } = await retry(() =>
    call<{ valueRanges: { values?: string[][] }[] }>(`/values:batchGet?${query}`));
  const empty = tabs.filter((_, i) => !valueRanges[i].values?.length);
  if (empty.length > 0) {
    await call("/values:batchUpdate", {
      valueInputOption: "RAW",
      data: empty.map((tab) => ({
        range: `${tab}!A1:${lastColumn(tab)}1`, values: [[...COLUMNS[tab]]],
      })),
    });
    done.push(`Wrote headers: ${empty.join(", ")}`);
  }

  const snapshot = await readSnapshot(); // also checks every header
  await retry(() => readRaw(["Activities"]));
  if (snapshot.checklists.length === 0) {
    await append("Checklists", DEFAULT_CHECKLISTS);
    done.push("Added starter checklists");
  }
  const known = new Set(snapshot.users.map((u) => keyOf("Users", u)));
  const newAdmins = adminEmails.filter((email) => !known.has(email));
  if (newAdmins.length > 0) {
    await append("Users", newAdmins.map((email) => ({
      email, name: email.split("@")[0], role: "admin", active: "TRUE",
    })));
    done.push(`Added ${newAdmins.length} admin(s) to Users`);
  }
  return done;
}
