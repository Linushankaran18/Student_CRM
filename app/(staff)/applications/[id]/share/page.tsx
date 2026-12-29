import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { CopyButton } from "@/components/copy-button";
import { Badge, SafeLink } from "@/components/ui";
import { requireStaff } from "@/lib/guard";
import { formatDate, isExpired, needsAttention, todayInColombo } from "@/lib/logic";
import { getSnapshot } from "@/lib/repo";

export const metadata: Metadata = { title: "Share pack" };

export default async function SharePackPage({ params }: PageProps<"/applications/[id]/share">) {
  await requireStaff();
  const { id } = await params;
  const data = await getSnapshot();
  const app = data.applications.find((a) => a.id === id);
  const student = app && data.students.find((s) => s.id === app.studentId);
  if (!app || !student) notFound();

  const today = todayInColombo();
  const documents = data.documents.filter((d) => d.applicationId === id);
  const ready = documents.filter((d) => (d.status === "Received" || d.status === "Verified") && !isExpired(d, today));
  const missing = documents.filter((d) => needsAttention(d) || (d.status !== "Not needed" && isExpired(d, today)));

  const details = [
    ["Student", student.name], ["Email", student.email], ["Phone", student.phone],
    ["Country", app.country], ["University", app.university], ["Course", app.course],
    ["Intake", app.intake], ["Partner", app.partner], ["Partner reference", app.partnerRef],
    ["Date shared", formatDate(app.sharedAt)],
  ].filter(([, value]) => value);
  const text = [
    ...details.map(([label, value]) => `${label}: ${value}`), "", "Documents:",
    ...ready.map((d) => `- ${d.docType}${d.driveLink ? `: ${d.driveLink}` : " (no Drive link)"}`),
  ].join("\n");

  return (
    <div className="mx-auto max-w-3xl">
      <Link href={`/students/${student.id}#${app.id}`} className="link text-sm print:hidden">Back to {student.name}</Link>
      <h1 className="mt-3 text-2xl font-semibold">Share pack: {student.name}, {app.country}</h1>
      <p className="mt-2 text-sm text-muted print:hidden">
        For staff only. Nothing is sent from here. Partners can open a Drive link only if you give
        them access in Google Drive. After sharing, record the date and reference on the application.
      </p>
      <div className="mt-4 flex flex-wrap items-center gap-3 print:hidden"><CopyButton text={text} /></div>

      {missing.length > 0 && (
        <p className="mt-5 rounded-md bg-amber-100 px-3 py-2 text-sm text-amber-900 print:hidden">
          Not ready: {missing.map((d) => d.docType).join(", ")}
        </p>
      )}
      <section className="card mt-5">
        <h2 className="font-semibold">Application</h2>
        <dl className="mt-3 grid gap-x-6 gap-y-2 text-sm sm:grid-cols-2">
          {details.map(([label, value]) => (
            <div key={label}><dt className="text-muted">{label}</dt><dd className="break-words">{value}</dd></div>
          ))}
        </dl>
        <p className="mt-3 text-sm"><SafeLink href={app.partnerLink}>Open in partner&apos;s portal</SafeLink></p>
      </section>
      <section className="card mt-5">
        <h2 className="font-semibold">Documents ready ({ready.length})</h2>
        {ready.length === 0 && <p className="mt-2 text-sm text-muted">No documents are received or verified yet.</p>}
        <ul className="mt-2 divide-y divide-line text-sm">
          {ready.map((d) => (
            <li key={d.id} className="flex flex-wrap items-center gap-3 py-2">
              <span className="flex-1">{d.docType}</span>
              {d.driveLink ? <SafeLink href={d.driveLink}>Open file</SafeLink> : <span className="text-muted">No Drive link</span>}
              <Badge>{d.status}</Badge>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
