// STARTER LISTS ONLY. Requirements change and depend on the student and the
// university. Check each country's official visa site, then edit in Settings.
import { COUNTRIES, type ChecklistItem } from "./constants";

const COMMON = [
  "Passport copy", "Academic transcripts", "Academic certificates",
  "English test result", "Statement of purpose", "CV", "Reference letters",
  "Financial evidence", "Offer letter",
];
const EXTRA: Record<(typeof COUNTRIES)[number], string[]> = {
  UK: ["CAS", "TB test certificate"],
  Canada: ["Attestation letter (PAL/TAL)", "Medical exam"],
  Australia: ["Confirmation of Enrolment (CoE)", "Health cover (OSHC)", "Genuine Student answers"],
  "New Zealand": ["Medical certificate", "Police certificate"],
  France: ["Campus France file", "Proof of accommodation"],
  Spain: ["Health insurance", "Medical certificate", "Police certificate"],
  Germany: ["Proof of funds (blocked account)", "Health insurance"],
  Netherlands: ["Residence permit application (via university)"],
  Poland: ["Health insurance", "Proof of accommodation"],
  Singapore: ["Student's Pass application"],
  Malaysia: ["EMGS application", "Medical report"],
};

export const DEFAULT_CHECKLISTS: ChecklistItem[] = COUNTRIES.flatMap((country) =>
  [...COMMON, ...EXTRA[country]].map((docType) => ({ country, docType })),
);
