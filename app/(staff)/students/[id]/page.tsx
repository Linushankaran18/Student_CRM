import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ActionForm } from "@/components/action-form";
import { ApplicationCard } from "@/components/application-card";
import { NewApplicationFields, ownerOptions, StudentFields } from "@/components/student-fields";
import { Select } from "@/components/ui";
import { addNoteAction, createApplicationAction, updateStudentAction } from "@/lib/actions";
import { requireStaff } from "@/lib/guard";
import { formatDateTime, todayInColombo } from "@/lib/logic";
import { getActivities, getSnapshot, versionOf } from "@/lib/repo";

export const metadata: Metadata = { title: "Student" };

export default async function StudentPage({ params, searchParams }: PageProps<"/students/[id]">) {
  await requireStaff();
  const { id } = await params;
  const { notice, edit } = await searchParams;
  const data = await getSnapshot();
  const student = data.students.find((s) => s.id === id);
  if (!student) notFound();

  const activities = await getActivities(id);
  const today = todayInColombo();
  const applications = data.applications.filter((a) => a.studentId === id);
  const countryOf = new Map(applications.map((a) => [a.id, a.country]));
  const owner = data.users.find((u) => u.email.trim().toLowerCase() === student.ownerEmail.trim().toLowerCase());

  return (
    <>
      <h1 className="text-2xl font-semibold">{student.name}</h1>
      <p className="mt-1 text-sm text-muted">
        <a className="link" href={`tel:${student.phone.replace(/[^\d+]/g, "")}`}>{student.phone}</a>
        {student.email && <> · <a className="link" href={`mailto:${student.email}`}>{student.email}</a></>}
        {" "}· Counsellor: {owner?.name || student.ownerEmail} · Added {formatDateTime(student.createdAt)}
      </p>
      {notice === "history" && (
        <p role="alert" className="mt-4 rounded-md bg-amber-100 px-3 py-2 text-sm text-amber-900">
          The student was saved, but the history entry was not. Please add a note.
        </p>
      )}
      <details className="mt-3" open={edit === "1"}>
        <summary className="btn-quiet">Edit student</summary>
        <ActionForm action={updateStudentAction} version={versionOf(student)} submitLabel="Save details" className="card mt-3">
          <input type="hidden" name="id" value={student.id} />
          <StudentFields student={student} owners={ownerOptions(data.users)} />
        </ActionForm>
      </details>

      <div className="mt-8 grid gap-8 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <div className="space-y-5">
          <h2 className="text-lg font-semibold">Applications ({applications.length})</h2>
          {applications.length === 0 && <p className="text-sm text-muted">No applications yet. Add one below.</p>}
          {applications.map((app) => (
            <ApplicationCard key={app.id} app={app} today={today}
              documents={data.documents.filter((d) => d.applicationId === app.id)} />
          ))}
          <details className="card">
            <summary className="link cursor-pointer text-sm">Add another application</summary>
            <p className="mt-3 text-sm text-muted">Files already received or verified for this student are reused.</p>
            <ActionForm action={createApplicationAction} submitLabel="Add application" resetOnSuccess className="mt-4">
              <input type="hidden" name="studentId" value={student.id} />
              <NewApplicationFields />
            </ActionForm>
          </details>
        </div>

        <section>
          <h2 className="text-lg font-semibold">History</h2>
          <ActionForm action={addNoteAction} submitLabel="Add note" quiet resetOnSuccess className="mt-4">
            <input type="hidden" name="studentId" value={student.id} />
            <label className="label">
              Note
              <textarea name="note" required maxLength={2000} rows={3} className="field" />
            </label>
            <div className="mt-3">
              <Select label="About" name="applicationId" placeholder="The student in general"
                options={applications.map((a) => ({ value: a.id, label: [a.country, a.university].filter(Boolean).join(" · ") }))} />
            </div>
          </ActionForm>
          <ol className="mt-6 space-y-4 border-l border-line pl-4">
            {activities.map((activity) => (
              <li key={activity.id} className="text-sm">
                <p className="whitespace-pre-wrap break-words">{activity.note}</p>
                <p className="mt-0.5 text-xs text-muted">
                  {formatDateTime(activity.at)} · {activity.byEmail}
                  {countryOf.has(activity.applicationId) && ` · ${countryOf.get(activity.applicationId)}`}
                </p>
              </li>
            ))}
          </ol>
          {activities.length === 0 && <p className="mt-4 text-sm text-muted">Nothing recorded yet.</p>}
        </section>
      </div>
    </>
  );
}
