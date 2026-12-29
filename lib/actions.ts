"use server";
// Each function here can be called by anyone who can reach the site, not only
// through our forms. So each one checks sign-in first, then validates its input.
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import type { ActionResult } from "./action-result";
import { AppError } from "./errors";
import { requireAdmin, requireStaff } from "./guard";
import { LABELS } from "./logic";
import * as repo from "./repo";
import * as schemas from "./schemas";

const read = (formData: FormData) => Object.fromEntries(formData);

/** Runs a save and turns any problem into a message the form can show. */
async function save(work: () => Promise<repo.SaveResult>, success: string): Promise<ActionResult> {
  try {
    const result = await work();
    revalidatePath("/", "layout");
    if (!result.changed) return { ok: true, message: "Nothing to change." };
    if (!result.logged) return { ok: true, message: `${success} The history entry could not be written, so please add a note.` };
    return { ok: true, message: success };
  } catch (error) {
    return explain(error);
  }
}

function explain(error: unknown): ActionResult {
  if (error instanceof z.ZodError) {
    const lines = error.issues.map((issue) => {
      const label = LABELS[String(issue.path[0] ?? "")];
      return label ? `${label}: ${issue.message}` : issue.message;
    });
    return { ok: false, message: [...new Set(lines)].join("\n") };
  }
  if (error instanceof AppError) return { ok: false, message: error.message, conflict: error.conflict };
  console.error(error);
  return { ok: false, message: "Something went wrong. Reload the page to check what was saved before trying again." };
}

export async function createStudentAction(formData: FormData): Promise<ActionResult> {
  const staff = await requireStaff();
  let result: repo.SaveResult;
  try {
    const input = read(formData);
    // Check both halves together, so staff see every mistake at once.
    const { student, application } = z
      .object({ ...schemas.studentSchema.shape, ...schemas.newApplicationSchema.shape })
      .transform((all) => ({
        student: schemas.studentSchema.parse(all),
        application: schemas.newApplicationSchema.parse(all),
      }))
      .parse(input);
    result = await repo.createStudent(student, application, staff.email);
    revalidatePath("/", "layout");
  } catch (error) {
    return explain(error);
  }
  redirect(`/students/${result.id}${result.logged ? "" : "?notice=history"}`);
}

export async function createLeadAction(formData: FormData): Promise<ActionResult> {
  const staff = await requireStaff();
  return save(
    async () => repo.createLead(schemas.newLeadSchema.parse(read(formData)), staff.email),
    "Contact added. You will be reminded on that date.",
  );
}

export async function updateLeadAction(formData: FormData): Promise<ActionResult> {
  const staff = await requireStaff();
  return save(async () => {
    const input = read(formData);
    return repo.updateLead(
      schemas.id.parse(input.id), schemas.version.parse(input.version),
      schemas.leadSchema.parse(input), staff.email,
    );
  }, "Contact saved.");
}

export async function logFollowUpAction(formData: FormData): Promise<ActionResult> {
  const staff = await requireStaff();
  return save(async () => {
    const input = read(formData);
    return repo.logFollowUp(
      schemas.id.parse(input.id), schemas.version.parse(input.version),
      schemas.followUpSchema.parse(input), staff.email,
    );
  }, "Feedback saved.");
}

export async function setLeadStatusAction(formData: FormData): Promise<ActionResult> {
  const staff = await requireStaff();
  return save(async () => {
    const input = read(formData);
    return repo.setLeadStatus(
      schemas.id.parse(input.id), schemas.version.parse(input.version),
      schemas.leadStatusSchema.parse(input.status), staff.email,
    );
  }, "Status changed.");
}

export async function moveLeadAction(formData: FormData): Promise<ActionResult> {
  const staff = await requireStaff();
  let result: repo.SaveResult;
  try {
    const input = read(formData);
    result = await repo.moveLeadToStudents(
      schemas.id.parse(input.id), schemas.version.parse(input.version),
      schemas.studentSchema.parse(input), schemas.newApplicationSchema.parse(input), staff.email,
    );
    revalidatePath("/", "layout");
  } catch (error) {
    return explain(error);
  }
  redirect(`/students/${result.id}${result.logged ? "" : "?notice=history"}`);
}

export async function updateStudentAction(formData: FormData): Promise<ActionResult> {
  const staff = await requireStaff();
  return save(async () => {
    const input = read(formData);
    return repo.updateStudent(
      schemas.id.parse(input.id), schemas.version.parse(input.version),
      schemas.studentSchema.parse(input), staff.email,
    );
  }, "Details saved.");
}

export async function createApplicationAction(formData: FormData): Promise<ActionResult> {
  const staff = await requireStaff();
  return save(async () => {
    const input = read(formData);
    return repo.createApplication(
      schemas.id.parse(input.studentId), schemas.newApplicationSchema.parse(input), staff.email,
    );
  }, "Application added.");
}

export async function updateApplicationAction(formData: FormData): Promise<ActionResult> {
  const staff = await requireStaff();
  return save(async () => {
    const input = read(formData);
    return repo.updateApplication(
      schemas.id.parse(input.id), schemas.version.parse(input.version),
      schemas.applicationEditSchema.parse(input), staff.email,
    );
  }, "Application saved.");
}

export async function addNoteAction(formData: FormData): Promise<ActionResult> {
  const staff = await requireStaff();
  return save(async () => {
    const input = read(formData);
    return repo.addNote(
      schemas.id.parse(input.studentId), z.string().max(100).parse(input.applicationId ?? ""),
      schemas.noteSchema.parse(input.note), staff.email,
    );
  }, "Note added.");
}

export async function updateDocumentAction(formData: FormData): Promise<ActionResult> {
  const staff = await requireStaff();
  return save(async () => {
    const input = read(formData);
    return repo.updateDocument(
      schemas.id.parse(input.id), schemas.version.parse(input.version),
      schemas.documentEditSchema.parse(input), staff.email,
    );
  }, "Document saved.");
}

export async function addDocumentAction(formData: FormData): Promise<ActionResult> {
  const staff = await requireStaff();
  return save(async () => {
    const input = read(formData);
    return repo.addDocument(
      schemas.id.parse(input.applicationId), schemas.docTypeSchema.parse(input.docType), staff.email,
    );
  }, "Document added.");
}

// ------------------------------------------------------------- admin only

export async function addChecklistItemAction(formData: FormData): Promise<ActionResult> {
  const admin = await requireAdmin();
  return save(async () => {
    const { country, docType } = schemas.checklistSchema.parse(read(formData));
    return repo.addChecklistItem(country, docType, admin.email);
  }, "Added.");
}

export async function removeChecklistItemAction(formData: FormData): Promise<ActionResult> {
  const admin = await requireAdmin();
  return save(async () => {
    // Loose on purpose, so an odd value typed into the Sheet can still be removed.
    const { country, docType } = z
      .object({ country: z.string().max(200), docType: z.string().max(500) })
      .parse(read(formData));
    return repo.removeChecklistItem(country, docType, admin.email);
  }, "Removed.");
}

export async function addUserAction(formData: FormData): Promise<ActionResult> {
  const admin = await requireAdmin();
  return save(
    async () => repo.addUser(schemas.newUserSchema.parse(read(formData)), admin.email),
    "Staff member added.",
  );
}

export async function updateUserAction(formData: FormData): Promise<ActionResult> {
  const admin = await requireAdmin();
  return save(async () => {
    const input = read(formData);
    return repo.updateUser(
      z.string().min(3).max(254).parse(input.id).trim().toLowerCase(), schemas.version.parse(input.version),
      schemas.userEditSchema.parse(input), admin.email,
    );
  }, "Staff member saved.");
}
