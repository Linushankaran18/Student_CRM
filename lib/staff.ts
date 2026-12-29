import "server-only";
import { getSnapshot } from "./repo";
import { AppError } from "./errors";

export type Role = "admin" | "counsellor";
export type StaffUser = { email: string; name: string; role: Role };

export const normaliseEmail = (email: string) => email.trim().toLowerCase();

/** People who can always get in, so a mistake in the Users tab cannot lock everyone out. */
export function bootstrapAdmins(): string[] {
  return (process.env.ADMIN_EMAILS ?? "").split(",").map(normaliseEmail).filter(Boolean);
}

/** Returns the staff member for this email, or null if they are not allowed in. */
export async function findStaff(email: string): Promise<StaffUser | null> {
  const wanted = normaliseEmail(email);
  const matches = (await getSnapshot()).users.filter((u) => normaliseEmail(u.email) === wanted);
  if (matches.length > 1) throw new AppError("This email is in the Users tab twice. Remove one row.");
  const row = matches[0];
  const name = row?.name.trim() || wanted.split("@")[0];
  if (bootstrapAdmins().includes(wanted)) return { email: wanted, name, role: "admin" };
  if (row?.active.trim().toUpperCase() !== "TRUE") return null;
  // Anything other than exactly "admin" gets the lower level of access.
  return { email: wanted, name, role: row.role.trim().toLowerCase() === "admin" ? "admin" : "counsellor" };
}
