import "server-only";
import { COLUMNS } from "./constants";
import { DEFAULT_CHECKLISTS } from "./default-checklists";
import { DEMO_USER } from "./demo";
import { FakeSheets } from "./fake-sheets";
import { todayInColombo } from "./logic";

function sampleSheet(): FakeSheets {
  const sheet = new FakeSheets();
  const add = (tab: string, ...rows: string[][]) => sheet.tabs.get(tab)!.push(...rows);
  const now = new Date();
  const at = now.toISOString();
  const day = (offset: number) => todayInColombo(new Date(now.getTime() + offset * 86_400_000));

  add("Users",
    [DEMO_USER.email, DEMO_USER.name, "admin", "TRUE"],
    ["counsellor@example.com", "Sample Counsellor", "counsellor", "TRUE"]);
  add("Checklists", ...DEFAULT_CHECKLISTS.map((c) => [c.country, c.docType]));
  add("Students",
    ["s1", "Sample Student A", "a@example.com", "+94 77 000 0001", DEMO_USER.email, at],
    ["s2", "Sample Student B", "b@example.com", "+94 77 000 0002", "counsellor@example.com", at],
    ["s3", "Sample Student C", "", "+94 77 000 0003", DEMO_USER.email, at]);
  const application = (
    id: string, studentId: string, country: string, stage: string, status: string,
    action: string, date: string, partner: string,
  ) => add("Applications", [
    id, studentId, country, "Example University", "Example course", "September 2027",
    stage, status, action, date, at, partner, "", "", "",
  ]);
  application("a1", "s1", "UK", "Preparing", "Active", "Collect transcripts", day(-2), "ApplyBoard");
  application("a2", "s1", "Canada", "Enrolled", "Active", "Discuss course options", day(0), "Direct");
  application("a3", "s2", "Australia", "Offer received", "Active", "Explain offer conditions", day(0), "Adventus");
  application("a4", "s3", "Germany", "Submitted", "On hold", "", "", "Direct");
  const document = (id: string, studentId: string, applicationId: string, type: string, status: string) =>
    add("Documents", [id, studentId, applicationId, type, status, "", "", at]);
  document("d1", "s1", "a1", "Passport copy", "Verified");
  document("d2", "s1", "a1", "Academic transcripts", "Pending");
  document("d3", "s1", "a2", "Passport copy", "Verified");
  document("d4", "s1", "a2", "English test result", "Rejected");
  document("d5", "s2", "a3", "Financial evidence", "Pending");
  document("d6", "s3", "a4", "Academic certificates", "Received");
  add("Leads",
    ["l1", "Sample Contact D", "+94 77 000 0004", "", "Known contact", "Sample Uncle", "UK", DEMO_USER.email, "In contact", "Ask about English test", day(-1), at, at],
    ["l2", "Sample Contact E", "+94 77 000 0005", "", "WhatsApp", "", "", DEMO_USER.email, "New", "First call", day(3), at, at],
    ["l3", "Sample Contact F", "+94 77 000 0006", "", "Referral", "Sample Student A", "Canada", DEMO_USER.email, "Eligible", "Move to Students", day(0), at, at]);
  add("Activities", ["n1", "s1", "a1", "Sample note: first meeting went well.", DEMO_USER.email, at]);
  return sheet;
}

// Kept on globalThis so changes survive while the dev server reloads code.
const store = globalThis as typeof globalThis & { crmDemoSheet?: FakeSheets };
export const demoFetch: typeof fetch = (input, init) => {
  const sheet = (store.crmDemoSheet ??= sampleSheet());
  // A server started before a tab existed gains it here, without losing its other data.
  if (Object.keys(COLUMNS).some((tab) => !sheet.tabs.has(tab))) {
    for (const [tab, rows] of sampleSheet().tabs) if (!sheet.tabs.has(tab)) sheet.tabs.set(tab, rows);
  }
  return sheet.fetch(input, init);
};
