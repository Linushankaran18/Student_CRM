import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ActionForm } from "@/components/action-form";
import { FeedbackFields } from "@/components/feedback-fields";
import { History } from "@/components/history";
import { LeadFields, NewApplicationFields, ownerOptions, StudentFields } from "@/components/student-fields";
import { Badge } from "@/components/ui";
import { logFollowUpAction, moveLeadAction, updateLeadAction } from "@/lib/actions";
import { LEAD_MOVED } from "@/lib/constants";
import { requireStaff } from "@/lib/guard";
import { formatDate, isLeadOpen, todayInColombo } from "@/lib/logic";
import { getActivities, getSnapshot, versionOf } from "@/lib/repo";

export const metadata: Metadata = { title: "Follow-up" };

export default async function LeadPage({ params, searchParams }: PageProps<"/leads/[id]">) {
  await requireStaff();
  const { id } = await params;
  const { move } = await searchParams;
  const data = await getSnapshot();
  const lead = data.leads.find((l) => l.id === id);
  if (!lead) notFound();
  const activities = await getActivities(id);
  const today = todayInColombo();
  const moved = lead.status === LEAD_MOVED;
  const overdue = isLeadOpen(lead) && lead.nextFollowUpDate < today;
  const version = versionOf(lead);
  const owners = ownerOptions(data.users);

  return (
    <>
      <Link href="/leads" className="link text-sm">All follow-ups</Link>
      <div className="mt-3 flex flex-wrap items-center gap-3">
        <h1 className="text-2xl font-semibold">{lead.name}</h1>
        <Badge>{lead.status}</Badge>
      </div>
      <p className="mt-1 text-sm text-muted">
        <a className="link" href={`tel:${lead.phone.replace(/[^\d+]/g, "")}`}>{lead.phone}</a>
        {lead.email && <> · <a className="link" href={`mailto:${lead.email}`}>{lead.email}</a></>}
        {" "}· {lead.source}{lead.referredBy && `, referred by ${lead.referredBy}`}
        {lead.country && ` · Interested in ${lead.country}`}
      </p>

      <div className="mt-6 grid gap-8 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <div className="space-y-5">
          {moved ? (
            <section className="card">
              <h2 className="font-semibold">Now a student</h2>
              <p className="mt-2 text-sm">
                <Link href={`/students/${id}`} className="link">Open {lead.name}&apos;s student profile</Link>
              </p>
            </section>
          ) : (
            <>
              {isLeadOpen(lead) && (
                <p className={`rounded-md px-3 py-2 text-sm ${overdue ? "bg-red-50 text-red-800" : "bg-brand-soft text-brand-dark"}`}>
                  {overdue ? "Overdue" : "Next"}: {lead.nextAction || "Get in touch"} · {formatDate(lead.nextFollowUpDate) || "no date"}
                </p>
              )}
              {lead.status === "Eligible" && (
                <details className="card" open={move === "1"}>
                  <summary className="btn">Move to Students</summary>
                  <p className="mt-3 text-sm text-muted">
                    Check the details and add the first application. The history comes along.
                  </p>
                  <ActionForm action={moveLeadAction} version={version} submitLabel="Move and create application" className="mt-4">
                    <input type="hidden" name="id" value={id} />
                    <StudentFields student={lead} owners={owners} />
                    <h3 className="mb-4 mt-6 font-semibold">First application</h3>
                    <NewApplicationFields country={lead.country} />
                  </ActionForm>
                </details>
              )}
              <section className="card">
                <h2 className="font-semibold">Add feedback</h2>
                <ActionForm action={logFollowUpAction} version={version} submitLabel="Save feedback" className="mt-3">
                  <input type="hidden" name="id" value={id} />
                  <FeedbackFields status={lead.status} nextFollowUpDate={lead.nextFollowUpDate} today={today} />
                </ActionForm>
                {lead.status !== "Eligible" && (
                  <p className="mt-4 text-sm text-muted">Set the status to Eligible to move this contact to Students.</p>
                )}
              </section>
              <details>
                <summary className="btn-quiet">Edit contact</summary>
                <ActionForm action={updateLeadAction} version={version} submitLabel="Save contact" className="card mt-3">
                  <input type="hidden" name="id" value={id} />
                  <StudentFields student={lead} owners={owners} />
                  <LeadFields lead={lead} />
                </ActionForm>
              </details>
            </>
          )}
        </div>
        <section>
          <h2 className="text-lg font-semibold">History</h2>
          <History activities={activities} />
        </section>
      </div>
    </>
  );
}
