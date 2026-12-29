import { describe, expect, it } from "vitest";
import type { Application, Snapshot, StudentDocument } from "../lib/constants";
import { addDays, buildDashboard, filterLeads, describeChanges, filterStudents, planDocuments, todayInColombo, whatsappNumber } from "../lib/logic";
import { applicationEditSchema, documentEditSchema, followUpSchema, noteSchema, studentSchema } from "../lib/schemas";

const app = (over: Partial<Application>): Application => ({
  id: "a", studentId: "s", country: "UK", university: "", course: "", intake: "", stage: "Enrolled",
  status: "Active", nextAction: "", nextActionDate: "", updatedAt: "", partner: "Direct",
  partnerRef: "", sharedAt: "", partnerLink: "", ...over,
});
const doc = (over: Partial<StudentDocument>): StudentDocument => ({
  id: "d", studentId: "s", applicationId: "a", docType: "CV", status: "Pending",
  driveLink: "", expiryDate: "", updatedAt: "", ...over,
});
const data = (applications: Application[], documents: StudentDocument[] = []): Snapshot => ({
  students: [{ id: "s", name: "Nila", email: "n@example.com", phone: "+94 77 123 4567", ownerEmail: "o@example.com", createdAt: "" }],
  applications, documents, checklists: [], users: [], leads: [],
});
const TODAY = "2027-01-10";

describe("rules", () => {
  it("uses Sri Lankan time for today", () => {
    expect(todayInColombo(new Date("2027-01-09T19:00:00Z"))).toBe("2027-01-10");
  });
  it("prefers verified files and skips expired or rejected ones", () => {
    const list = [{ country: "UK", docType: "CV" }, { country: "UK", docType: "Passport" }, { country: "UK", docType: "IELTS" }];
    const plan = planDocuments("UK", list, [
      doc({ status: "Received", driveLink: "new", updatedAt: "3" }),
      doc({ status: "Verified", driveLink: "good", updatedAt: "1" }),
      doc({ docType: "Passport", status: "Verified", expiryDate: "2027-01-09" }),
      doc({ docType: "IELTS", status: "Rejected" }),
    ], TODAY);
    expect(plan.map((d) => [d.status, d.driveLink])).toEqual([["Verified", "good"], ["Pending", ""], ["Pending", ""]]);
  });
  it("sorts follow-ups into overdue and today, ignoring closed and orphaned applications", () => {
    const result = buildDashboard(data([
      app({ id: "1", nextActionDate: "2027-01-09" }), app({ id: "2", nextActionDate: TODAY }),
      app({ id: "3", nextActionDate: "2027-01-11" }), app({ id: "4", nextActionDate: "2027-01-01", status: "Withdrawn" }),
      app({ id: "5", nextActionDate: "2027-01-01", studentId: "gone" }), app({ id: "6", stage: "Odd value" }),
    ], [doc({ applicationId: "1" }), doc({ applicationId: "4" })]), TODAY);
    expect(result.overdue.map((f) => f.app.id)).toEqual(["1"]);
    expect(result.dueToday.map((f) => f.app.id)).toEqual(["2"]);
    expect(result.noDate.map((f) => f.app.id)).toEqual(["6"]);
    expect(result.pendingDocuments.map((f) => f.app.id)).toEqual(["1"]);
    expect(result.byStage.reduce((n, s) => n + s.count, 0)).toBe(result.openCount);
  });
  it("needs all filters to match one application", () => {
    const d = data([app({ country: "UK", stage: "Submitted" }), app({ country: "Canada", stage: "Enrolled" })]);
    expect(filterStudents(d, { country: "UK", stage: "Submitted" })).toHaveLength(1);
    expect(filterStudents(d, { country: "UK", stage: "Enrolled" })).toHaveLength(0);
    expect(filterStudents(d, { q: "77123" })).toHaveLength(1);
    expect(filterStudents(d, { q: "nobody" })).toHaveLength(0);
  });
  it("describes changes in words", () => {
    expect(describeChanges({ stage: "Enrolled", course: "x" }, { stage: "Submitted", course: "x" })).toBe("Stage: Enrolled → Submitted");
  });
});

describe("contacts", () => {
  it.each([["077 123 4567", "94771234567"], ["+94 77 123 4567", "94771234567"], ["771234567", "94771234567"], ["+44 7700 900123", "447700900123"], ["12345", ""]])(
    "turns %s into a WhatsApp number", (phone, expected) => expect(whatsappNumber(phone)).toBe(expected));
  it("adds days across a year end", () => expect(addDays("2026-12-31", 1)).toBe("2027-01-01"));
  it("filters by text, phone style and status", () => {
    const l = { name: "Nila", phone: "+94 77 123 4567", email: "", referredBy: "Uncle", status: "New", source: "Referral", country: "UK", ownerEmail: "o@example.com" };
    const none = { q: "", status: "", source: "", country: "", owner: "" };
    expect(filterLeads([l], { ...none, q: "0771234" })).toHaveLength(1);
    expect(filterLeads([l], { ...none, q: "uncle", status: "New" })).toHaveLength(1);
    expect(filterLeads([l], { ...none, status: "Eligible" })).toHaveLength(0);
  });
});

describe("validation", () => {
  it("never lets an open contact lose its follow-up date", () => {
    const f = { note: "Called", nextAction: "x" };
    expect(followUpSchema.safeParse({ ...f, status: "In contact", nextFollowUpDate: "" }).success).toBe(false);
    expect(followUpSchema.safeParse({ ...f, status: "Eligible", nextFollowUpDate: "2020-01-01" }).success).toBe(false);
    expect(followUpSchema.safeParse({ ...f, status: "In contact", nextFollowUpDate: "2099-01-01" }).success).toBe(true);
    expect(followUpSchema.parse({ ...f, status: "Not interested", nextFollowUpDate: "2099-01-01" }).nextFollowUpDate).toBe("");
  });
  const base = {
    university: "", course: "", intake: "", stage: "Enrolled", status: "Active", nextAction: "",
    nextActionDate: "", partner: "Direct", partnerRef: "", sharedAt: "",
  };
  it.each(["http://example.com", "javascript:alert(1)", "example.com", "https://a:b@example.com"])("refuses partner link %s", (partnerLink) => {
    expect(applicationEditSchema.safeParse({ ...base, partnerLink }).success).toBe(false);
  });
  it("accepts good links and rejects unknown stages and dates", () => {
    expect(applicationEditSchema.safeParse({ ...base, partnerLink: "https://example.com/x" }).success).toBe(true);
    expect(applicationEditSchema.safeParse({ ...base, partnerLink: "", stage: "Nope" }).success).toBe(false);
    expect(applicationEditSchema.safeParse({ ...base, partnerLink: "", sharedAt: "2027-02-31" }).success).toBe(false);
  });
  it("accepts only Google Drive for documents", () => {
    const d = { status: "Received", expiryDate: "" };
    expect(documentEditSchema.safeParse({ ...d, driveLink: "https://drive.google.com/file/d/1" }).success).toBe(true);
    expect(documentEditSchema.safeParse({ ...d, driveLink: "https://drive.google.com.evil.example/1" }).success).toBe(false);
  });
  it("catches passport-like numbers in notes, and allows ordinary notes", () => {
    expect(noteSchema.safeParse("Passport N1234567").success).toBe(false);
    expect(noteSchema.safeParse("Called 0771234567, IELTS 6.5").success).toBe(true);
  });
  it("lets email be blank", () => {
    expect(studentSchema.safeParse({ name: "A", email: "", phone: "0771234567", ownerEmail: "o@example.com" }).success).toBe(true);
  });
});
