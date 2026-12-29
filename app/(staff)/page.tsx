import { requireStaff } from "@/lib/guard";

export default async function DashboardPage() {
  const staff = await requireStaff();
  return <h1 className="text-2xl font-semibold">Welcome, {staff.name}</h1>;
}
