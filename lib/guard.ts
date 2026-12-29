import "server-only";
import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { DEMO_USER, demoMode } from "@/lib/demo";
import { findStaff, type StaffUser } from "@/lib/staff";

/**
 * Call this first in every page and every server action.
 * It re-checks the allow-list each time, so removing someone takes effect on
 * their next click rather than when their cookie expires.
 */
export async function requireStaff(): Promise<StaffUser> {
  if (demoMode()) return DEMO_USER;
  const session = await auth();
  const email = session?.user?.email;
  if (!email) redirect("/login");
  const staff = await findStaff(email);
  if (!staff) redirect("/login?error=AccessDenied");
  return staff;
}

export async function requireAdmin(): Promise<StaffUser> {
  const staff = await requireStaff();
  if (staff.role !== "admin") redirect("/");
  return staff;
}
