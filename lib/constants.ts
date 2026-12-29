export const COUNTRIES = [
  "UK", "Canada", "Australia", "New Zealand", "France", "Spain", "Germany",
  "Netherlands", "Poland", "Singapore", "Malaysia",
] as const;
export const PARTNERS = ["Direct", "ApplyBoard", "Adventus", "KC International", "Other"] as const;
/** How far the application has travelled. */
export const STAGES = [
  "Enrolled", "Preparing", "Submitted", "Offer received", "Visa applied",
  "Visa granted", "Success",
] as const;
/** Whether it is still moving. Separate from stage, so a refusal keeps its place. */
export const STATUSES = ["Active", "On hold", "Rejected", "Visa refused", "Withdrawn"] as const;
export const DOC_STATUSES = ["Pending", "Received", "Rejected", "Verified", "Not needed"] as const;
export const ROLES = ["admin", "counsellor"] as const;

/** Column order of each tab. This must match the header row in the Sheet. */
export const COLUMNS = {
  Students: ["id", "name", "email", "phone", "ownerEmail", "createdAt"],
  Applications: [
    "id", "studentId", "country", "university", "course", "intake", "stage",
    "status", "nextAction", "nextActionDate", "updatedAt", "partner",
    "partnerRef", "sharedAt", "partnerLink",
  ],
  Documents: [
    "id", "studentId", "applicationId", "docType", "status", "driveLink",
    "expiryDate", "updatedAt",
  ],
  Activities: ["id", "studentId", "applicationId", "note", "byEmail", "at"],
  Checklists: ["country", "docType"],
  Users: ["email", "name", "role", "active"],
} as const;

export type Tab = keyof typeof COLUMNS;
// Values read from the Sheet are plain text: a person can type anything there.
export type Row<T extends Tab> = Record<(typeof COLUMNS)[T][number], string>;
export type Student = Row<"Students">;
export type Application = Row<"Applications">;
export type StudentDocument = Row<"Documents">;
export type Activity = Row<"Activities">;
export type ChecklistItem = Row<"Checklists">;
export type User = Row<"Users">;

export type Snapshot = {
  students: Student[];
  applications: Application[];
  documents: StudentDocument[];
  checklists: ChecklistItem[];
  users: User[];
};
