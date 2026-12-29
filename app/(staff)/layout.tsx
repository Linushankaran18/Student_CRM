import Link from "next/link";
import { signOut } from "@/auth";
import { demoMode } from "@/lib/demo";
import { requireStaff } from "@/lib/guard";

// This check is only for showing the right menu. Layouts do not re-run on every
// navigation, so each page calls requireStaff() itself as well.
export default async function StaffLayout({ children }: LayoutProps<"/">) {
  const staff = await requireStaff();

  async function signOutNow() {
    "use server";
    await signOut({ redirectTo: "/login" });
  }

  return (
    <>
      {demoMode() && (
        <p className="bg-amber-100 px-4 py-2 text-center text-sm text-amber-900 print:hidden">
          Demo mode: sign-in is off and all data is made up. Changes are lost when the server stops.
          Do not enter real student details.
        </p>
      )}
      <header className="border-b border-line bg-white print:hidden">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-6 gap-y-2 px-4 py-3">
          <Link href="/" className="font-semibold text-brand">Student CRM</Link>
          <nav className="flex flex-wrap gap-x-5 text-sm">
            <Link href="/" className="hover:text-brand">Dashboard</Link>
            <Link href="/students" className="hover:text-brand">Students</Link>
            <Link href="/students/new" className="hover:text-brand">Add student</Link>
            {staff.role === "admin" && <Link href="/settings" className="hover:text-brand">Settings</Link>}
          </nav>
          <form action={signOutNow} className="ml-auto flex items-center gap-3 text-sm">
            <span className="hidden text-muted sm:inline">{staff.email}</span>
            {!demoMode() && <button className="link cursor-pointer">Sign out</button>}
          </form>
        </div>
      </header>
      <main className="mx-auto max-w-6xl px-4 py-8">{children}</main>
    </>
  );
}
