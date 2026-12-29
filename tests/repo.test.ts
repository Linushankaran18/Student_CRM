import { generateKeyPairSync } from "node:crypto";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { FakeSheets } from "../lib/fake-sheets";
import * as repo from "../lib/repo";
import { findStaff } from "../lib/staff";
import type { ApplicationEdit, NewApplicationInput, StudentInput } from "../lib/schemas";

const { privateKey } = generateKeyPairSync("rsa", {
  modulusLength: 2048,
  privateKeyEncoding: { type: "pkcs8", format: "pem" },
  publicKeyEncoding: { type: "spki", format: "pem" },
});
const BY = "asha@example.com";
const student: StudentInput = {
  name: "Test Student", email: "student@example.com", phone: "+94 77 000 0000", ownerEmail: BY,
};
const uk: NewApplicationInput = {
  country: "UK", university: "Uni A", course: "MSc", intake: "Sept 2027",
  partner: "Direct", nextAction: "Call", nextActionDate: "2027-01-05",
};
const edit: ApplicationEdit = {
  university: "Uni A", course: "MSc", intake: "Sept 2027", stage: "Submitted", status: "Active",
  nextAction: "", nextActionDate: "", partner: "ApplyBoard", partnerRef: "AB-1",
  sharedAt: "2027-01-02", partnerLink: "https://example.com/a",
};

let sheet: FakeSheets;
beforeEach(() => {
  process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL = "robot@example.com";
  process.env.GOOGLE_PRIVATE_KEY = privateKey.replace(/\n/g, "\\n");
  process.env.GOOGLE_SHEET_ID = "sheet";
  process.env.ADMIN_EMAILS = "boss@example.com";
  sheet = new FakeSheets();
  sheet.tabs.get("Users")!.push([BY, "Asha", "counsellor", "TRUE"], ["old@example.com", "Old", "admin", "FALSE"]);
  sheet.tabs.get("Checklists")!.push(["UK", "Passport copy"], ["UK", "CV"], ["Canada", "Passport copy"], ["Canada", "Medical"]);
  vi.stubGlobal("fetch", sheet.fetch);
  // Make retries instant.
  vi.stubGlobal("setTimeout", (fn: () => void) => { queueMicrotask(fn); return 0; });
  vi.spyOn(console, "error").mockImplementation(() => {});
});

const addStudent = async () => {
  const { id } = await repo.createStudent(student, uk, BY);
  const app = (await repo.getSnapshot()).applications[0];
  return { id, app };
};

describe("creating", () => {
  it("adds student, application, checklist and history", async () => {
    const { id, app } = await addStudent();
    const data = await repo.getSnapshot();
    expect(data.students[0]).toMatchObject({ id, name: "Test Student" });
    expect(app).toMatchObject({ studentId: id, stage: "Enrolled", status: "Active", country: "UK" });
    expect(data.documents.map((d) => [d.docType, d.status])).toEqual([["Passport copy", "Pending"], ["CV", "Pending"]]);
    expect(await repo.getActivities(id)).toHaveLength(1);
  });
  it("reuses a verified document in a second country", async () => {
    const { id } = await addStudent();
    const passport = (await repo.getSnapshot()).documents[0];
    await repo.updateDocument(passport.id, passport.updatedAt,
      { status: "Verified", driveLink: "https://drive.google.com/x", expiryDate: "2099-01-01" }, BY);
    const { id: appId } = await repo.createApplication(id, { ...uk, country: "Canada" }, BY);
    const docs = (await repo.getSnapshot()).documents.filter((d) => d.applicationId === appId);
    expect(docs).toMatchObject([
      { docType: "Passport copy", status: "Verified", driveLink: "https://drive.google.com/x" },
      { docType: "Medical", status: "Pending" },
    ]);
  });
  it("stores a formula as plain text using RAW", async () => {
    await repo.createStudent({ ...student, name: '=HYPERLINK("x")' }, uk, BY);
    expect(sheet.rows("Students")[0][1]).toBe('=HYPERLINK("x")');
  });
  it("shows no half-made student when a step fails, and refuses duplicates", async () => {
    sheet.intercept = (kind) => (kind === "append" ? 400 : undefined);
    await expect(repo.createStudent(student, uk, BY)).rejects.toThrow();
    expect(sheet.rows("Students")).toHaveLength(0);
    sheet.intercept = () => undefined;
    await addStudent();
    await expect(repo.createStudent(student, uk, BY)).rejects.toThrow(/already uses this email/);
  });
});

describe("updating", () => {
  it("finds the row by id after the Sheet is re-sorted", async () => {
    const { id, app } = await addStudent();
    const { id: other } = await repo.createApplication(id, { ...uk, country: "Canada" }, BY);
    const rows = sheet.tabs.get("Applications")!;
    [rows[1], rows[2]] = [rows[2], rows[1]];
    await repo.updateApplication(app.id, app.updatedAt, edit, BY);
    const apps = (await repo.getSnapshot()).applications;
    expect(apps.find((a) => a.id === app.id)!.stage).toBe("Submitted");
    expect(apps.find((a) => a.id === other)!.stage).toBe("Enrolled");
  });
  it("rejects a save when updatedAt changed", async () => {
    const { app } = await addStudent();
    await new Promise((r) => setImmediate(r));
    sheet.tabs.get("Applications")![1][10] = "2030-01-01T00:00:00.000Z";
    await expect(repo.updateApplication(app.id, app.updatedAt, edit, BY)).rejects.toMatchObject({ conflict: true });
    expect(sheet.count("update")).toBe(0);
  });
  it("lets only one of two simultaneous saves win", async () => {
    const { app } = await addStudent();
    sheet.tabs.get("Applications")![1][10] = "2020-01-01T00:00:00.000Z";
    const results = await Promise.allSettled([
      repo.updateApplication(app.id, "2020-01-01T00:00:00.000Z", edit, BY),
      repo.updateApplication(app.id, "2020-01-01T00:00:00.000Z", { ...edit, stage: "Preparing" }, BY),
    ]);
    expect(results.map((r) => r.status)).toEqual(["fulfilled", "rejected"]);
  });
  it("rejects a stale student edit using the row fingerprint", async () => {
    const { id } = await addStudent();
    const version = repo.versionOf((await repo.getSnapshot()).students[0]);
    await repo.updateStudent(id, version, { ...student, phone: "0771111111" }, BY);
    await expect(repo.updateStudent(id, version, student, BY)).rejects.toMatchObject({ conflict: true });
  });
  it("logs what changed, and writes nothing when nothing did", async () => {
    const { id, app } = await addStudent();
    await repo.updateApplication(app.id, app.updatedAt, edit, BY);
    expect((await repo.getActivities(id)).some((a) => a.note.includes("Stage: Enrolled → Submitted"))).toBe(true);
    const current = (await repo.getSnapshot()).applications[0];
    const result = await repo.updateApplication(app.id, current.updatedAt, edit, BY);
    expect(result.changed).toBe(false);
    expect(sheet.count("update")).toBe(1);
  });
  it("reports a saved change whose history entry failed", async () => {
    const { app } = await addStudent();
    sheet.intercept = (kind) => (kind === "append" ? 500 : undefined);
    expect(await repo.updateApplication(app.id, app.updatedAt, edit, BY)).toMatchObject({ changed: true, logged: false });
  });
});

describe("unreliable network", () => {
  it("retries reads and updates on 429", async () => {
    const { app } = await addStudent();
    const failed = new Set<string>();
    sheet.intercept = (kind) => {
      if (kind === "append" || failed.has(kind)) return undefined;
      failed.add(kind);
      return 429;
    };
    await repo.updateApplication(app.id, app.updatedAt, edit, BY);
    expect((await repo.getSnapshot()).applications[0].stage).toBe("Submitted");
  });
  it("does not add a row twice, or report a conflict, when a reply is lost", async () => {
    let lost = 0;
    sheet.intercept = (kind) => (kind === "append" && lost++ === 0 ? "lost" : undefined);
    const { app } = await addStudent();
    expect(sheet.rows("Documents")).toHaveLength(2);
    lost = 0;
    sheet.intercept = (kind) => (kind === "update" && lost++ === 0 ? "lost" : undefined);
    await repo.updateApplication(app.id, app.updatedAt, edit, BY);
    expect(sheet.count("update")).toBe(1);
  });
  it("gives up after four tries, and never retries a permission error", async () => {
    sheet.intercept = () => 429;
    await expect(repo.getSnapshot()).rejects.toThrow(/busy/);
    expect(sheet.count("read")).toBe(4);
    sheet.intercept = () => 403;
    await expect(repo.getSnapshot()).rejects.toThrow(/403/);
    expect(sheet.count("read")).toBe(5);
  });
});

describe("structure, checklists and staff", () => {
  it("stops if a column was moved", async () => {
    sheet.tabs.get("Students")![0].reverse();
    await expect(repo.getSnapshot()).rejects.toThrow(/header row/);
  });
  it("loads a page in one request", async () => {
    await repo.getSnapshot();
    expect(sheet.calls).toHaveLength(1);
  });
  it("adds and removes checklist items", async () => {
    await repo.addChecklistItem("UK", "CAS", BY);
    await expect(repo.addChecklistItem("UK", "cas", BY)).rejects.toThrow(/already/);
    await repo.removeChecklistItem("UK", "Passport copy", BY);
    expect((await repo.getSnapshot()).checklists.filter((c) => c.country === "UK").map((c) => c.docType)).toEqual(["CV", "CAS"]);
  });
  it("allows active staff and bootstrap admins only", async () => {
    expect(await findStaff(" Asha@Example.com")).toMatchObject({ role: "counsellor" });
    expect(await findStaff("boss@example.com")).toMatchObject({ role: "admin" });
    expect(await findStaff("old@example.com")).toBeNull();
    expect(await findStaff("stranger@example.com")).toBeNull();
  });
  it("stops an admin removing their own access", async () => {
    await expect(repo.updateUser(BY, "x", { name: "A", role: "counsellor", active: "TRUE" }, BY)).rejects.toThrow(/own admin/);
  });
  it("sets up an empty Sheet once", async () => {
    sheet = new FakeSheets(false);
    sheet.tabs.set("Sheet1", []);
    vi.stubGlobal("fetch", sheet.fetch);
    expect(await repo.setupSheet(["boss@example.com"])).toHaveLength(4);
    expect(await repo.setupSheet(["boss@example.com"])).toEqual([]);
  });
});

describe("follow-ups", () => {
  const contact = {
    ...student, email: "", source: "Known contact" as const, referredBy: "Uncle", country: "UK" as const,
    nextAction: "Call", nextFollowUpDate: "2099-01-01",
  };
  const lead = async () => (await repo.getSnapshot()).leads[0];
  const eligible = async () => {
    const { id } = await repo.createLead(contact, BY);
    await repo.logFollowUp(id, (await lead()).updatedAt, { note: "Good results", status: "Eligible", nextAction: "", nextFollowUpDate: "2099-01-02" }, BY);
    return lead();
  };
  it("moves an eligible contact, keeping the id, link and history", async () => {
    const l = await eligible();
    await repo.moveLeadToStudents(l.id, l.updatedAt, student, uk, BY);
    const data = await repo.getSnapshot();
    expect(data.students[0].id).toBe(l.id);
    expect(data.applications).toMatchObject([{ studentId: l.id, country: "UK" }]);
    expect(data.leads[0]).toMatchObject({ status: "Moved to students", nextFollowUpDate: "" });
    expect((await repo.getActivities(l.id)).some((a) => a.note.startsWith("Good results"))).toBe(true);
    await expect(repo.moveLeadToStudents(l.id, data.leads[0].updatedAt, student, uk, BY)).rejects.toThrow(/already a student/);
  });
  it("refuses a contact who is not eligible, and duplicates written differently", async () => {
    const { id } = await repo.createLead(contact, BY);
    await expect(repo.moveLeadToStudents(id, (await lead()).updatedAt, student, uk, BY)).rejects.toThrow(/Eligible/);
    await expect(repo.createLead({ ...contact, name: "test student", phone: "0770000000" }, BY)).rejects.toThrow(/already in Follow-ups/);
  });
  it.each([1, 2, 3])("can be finished after failing part way (save %i)", async (failAt) => {
    const l = await eligible();
    let saves = 0;
    sheet.intercept = (kind) => (kind !== "read" && ++saves === failAt + 1 ? 400 : undefined);
    await expect(repo.moveLeadToStudents(l.id, l.updatedAt, student, uk, BY)).rejects.toThrow();
    sheet.intercept = () => undefined;
    await repo.moveLeadToStudents(l.id, l.updatedAt, student, uk, BY);
    const data = await repo.getSnapshot();
    expect([data.students.length, data.applications.length, data.leads[0].status]).toEqual([1, 1, "Moved to students"]);
  });
  it("changes status from the board without touching the date, and refuses a stale card", async () => {
    const { id } = await repo.createLead(contact, BY);
    const version = (await lead()).updatedAt;
    sheet.tabs.get("Leads")![1][12] = "2020-01-01T00:00:00.000Z";
    await expect(repo.setLeadStatus(id, version, "Eligible", BY)).rejects.toMatchObject({ conflict: true });
    await repo.setLeadStatus(id, "2020-01-01T00:00:00.000Z", "Eligible", BY);
    expect(await lead()).toMatchObject({ status: "Eligible", nextFollowUpDate: "2099-01-01" });
  });
  it("finds the latest feedback, not automatic entries", async () => {
    const l = await eligible();
    await repo.setLeadStatus(l.id, l.updatedAt, "In contact", BY);
    expect((await repo.getLatestFeedback()).get(l.id)).toBe("Good results");
  });
});
