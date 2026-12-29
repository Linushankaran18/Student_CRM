import type { Metadata } from "next";
import { ActionForm } from "@/components/action-form";
import { NewApplicationFields, ownerOptions, StudentFields } from "@/components/student-fields";
import { createStudentAction } from "@/lib/actions";
import { requireStaff } from "@/lib/guard";
import { getSnapshot } from "@/lib/repo";

export const metadata: Metadata = { title: "Add student" };

export default async function NewStudentPage() {
  const staff = await requireStaff();
  const { users } = await getSnapshot();
  return (
    <div className="mx-auto max-w-2xl">
      <h1 className="text-2xl font-semibold">Add student</h1>
      <p className="mt-1 text-sm text-muted">
        The country&apos;s document checklist is added for you. Do not enter passport numbers.
      </p>
      <ActionForm action={createStudentAction} submitLabel="Add student" className="card mt-6">
        <h2 className="mb-4 font-semibold">Student</h2>
        <StudentFields owners={ownerOptions(users, staff)} defaultOwner={staff.email} />
        <h2 className="mb-4 mt-8 font-semibold">First application</h2>
        <NewApplicationFields />
      </ActionForm>
    </div>
  );
}
