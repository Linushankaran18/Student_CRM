import { z } from "zod";
import {
  COUNTRIES, DOC_STATUSES, LEAD_OPEN_STATUSES, LEAD_SOURCES, LEAD_STATUSES, PARTNERS, ROLES, STAGES, STATUSES,
} from "./constants";
import { isLeadOpen, todayInColombo } from "./logic";

// Sri Lankan passports are a letter or two followed by seven digits. This is a
// safety net for free-text boxes, not a guarantee.
const PASSPORT_LIKE = /\b[A-Z]{1,2}\s?\d{7}\b/i;
const text = (max: number) => z.string().trim().max(max, `Keep this under ${max} characters`);
const freeText = (max: number) =>
  text(max).refine((v) => !PASSPORT_LIKE.test(v), {
    message: "This looks like a passport number. Keep those in the Drive file only.",
  });
const optionalDate = z.union([z.literal(""), z.iso.date("Enter a valid date")]);

function hasHttpsHost(value: string, hosts?: string[]) {
  try {
    const url = new URL(value);
    if (url.protocol !== "https:" || url.username || url.password) return false;
    return !hosts || hosts.includes(url.hostname);
  } catch {
    return false;
  }
}
const httpsLink = text(2000).refine((v) => v === "" || hasHttpsHost(v), {
  message: "Enter a full link starting with https://",
});
const driveLink = text(2000).refine(
  (v) => v === "" || hasHttpsHost(v, ["drive.google.com", "docs.google.com"]),
  { message: "Paste a Google Drive link (https://drive.google.com/...)" },
);

export const id = z.string().min(1).max(100);
export const version = z.string().min(1, "Reload the page and try again").max(100);

export const studentSchema = z.object({
  name: freeText(120).min(1, "Enter the student's name"),
  email: z.union([z.literal(""), z.string().trim().toLowerCase().pipe(z.email("Enter a valid email"))]),
  phone: text(30).regex(/^\+?[\d\s()-]{7,}$/, "Enter a valid phone number"),
  ownerEmail: z.string().trim().toLowerCase().pipe(z.email("Choose a counsellor")),
});

export const applicationEditSchema = z.object({
  university: freeText(200),
  course: freeText(200),
  intake: freeText(60),
  stage: z.enum(STAGES, "Choose a stage"),
  status: z.enum(STATUSES, "Choose a status"),
  nextAction: freeText(300),
  nextActionDate: optionalDate,
  partner: z.enum(PARTNERS, "Choose a partner"),
  partnerRef: text(100),
  sharedAt: optionalDate,
  partnerLink: httpsLink,
});

export const newApplicationSchema = applicationEditSchema
  .pick({
    university: true, course: true, intake: true, partner: true,
    nextAction: true, nextActionDate: true,
  })
  .extend({ country: z.enum(COUNTRIES, "Choose a country") });

export const documentEditSchema = z.object({
  status: z.enum(DOC_STATUSES, "Choose a status"),
  driveLink,
  expiryDate: optionalDate,
});

export const docTypeSchema = freeText(100).min(1, "Enter a document name");
export const noteSchema = freeText(2000).min(1, "Write a note first");
export const checklistSchema = z.object({
  country: z.enum(COUNTRIES, "Choose a country"),
  docType: docTypeSchema,
});
export const newUserSchema = z.object({
  email: z.string().trim().toLowerCase().pipe(z.email("Enter a valid email")),
  name: text(120).min(1, "Enter a name"),
  role: z.enum(ROLES, "Choose a role"),
});
export const userEditSchema = z.object({
  name: text(120).min(1, "Enter a name"),
  role: z.enum(ROLES, "Choose a role"),
  active: z.enum(["TRUE", "FALSE"]),
});

export const leadSchema = studentSchema.extend({
  source: z.enum(LEAD_SOURCES, "Choose where they came from"),
  referredBy: freeText(120),
  country: z.union([z.literal(""), z.enum(COUNTRIES)]),
});
const followUpDate = z.iso
  .date("Choose a date, so this contact is not forgotten")
  .refine((date) => date >= todayInColombo(), "Choose today or a later date");
export const newLeadSchema = leadSchema.extend({
  nextAction: freeText(300),
  nextFollowUpDate: followUpDate,
});
/** For the board. Closing a contact needs feedback, so only open statuses are allowed. */
export const leadStatusSchema = z.enum(LEAD_OPEN_STATUSES, "Choose a status");
/** An open contact must always have a next date. A closed one has none. */
export const followUpSchema = z
  .object({
    note: noteSchema,
    status: z.enum(LEAD_STATUSES, "Choose a status"),
    nextAction: freeText(300),
    nextFollowUpDate: z.string(),
  })
  .transform((value, context) => {
    if (!isLeadOpen(value)) return { ...value, nextAction: "", nextFollowUpDate: "" };
    const date = followUpDate.safeParse(value.nextFollowUpDate);
    if (!date.success) {
      context.addIssue({ code: "custom", path: ["nextFollowUpDate"], message: date.error.issues[0].message });
      return z.NEVER;
    }
    return value;
  });

export type LeadInput = z.infer<typeof leadSchema>;
export type NewLeadInput = z.infer<typeof newLeadSchema>;
export type FollowUpInput = z.infer<typeof followUpSchema>;
export type StudentInput = z.infer<typeof studentSchema>;
export type NewApplicationInput = z.infer<typeof newApplicationSchema>;
export type ApplicationEdit = z.infer<typeof applicationEditSchema>;
export type DocumentEdit = z.infer<typeof documentEditSchema>;
export type NewUserInput = z.infer<typeof newUserSchema>;
export type UserEdit = z.infer<typeof userEditSchema>;
