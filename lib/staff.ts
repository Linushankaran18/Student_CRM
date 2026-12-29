import "server-only";

export type Role = "admin" | "counsellor";
export type StaffUser = { email: string; name: string; role: Role };

export const normaliseEmail = (email: string) => email.trim().toLowerCase();

/** People who can always get in, even when the Sheet is empty or broken. */
export function bootstrapAdmins(): string[] {
  return (process.env.ADMIN_EMAILS ?? "")
    .split(",")
    .map(normaliseEmail)
    .filter(Boolean);
}

/** Returns the staff member for this email, or null if they are not allowed in. */
export async function findStaff(email: string): Promise<StaffUser | null> {
  const wanted = normaliseEmail(email);
  if (bootstrapAdmins().includes(wanted)) {
    return { email: wanted, name: wanted.split("@")[0], role: "admin" };
  }
  return null;
}
