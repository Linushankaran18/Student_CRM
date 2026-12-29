import Link from "next/link";
import { signOut } from "@/auth";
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
            <button className="link cursor-pointer">Sign out</button>
          </form>
        </div>
      </header>
      <main className="mx-auto max-w-6xl px-4 py-8">{children}</main>
    </>
  );
}
