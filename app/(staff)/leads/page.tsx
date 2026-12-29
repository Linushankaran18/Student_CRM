import type { Metadata } from "next";
import Form from "next/form";
import Link from "next/link";
import { ActionForm } from "@/components/action-form";
import { LeadList } from "@/components/lead-list";
import { LeadFields, ownerOptions, StudentFields } from "@/components/student-fields";
import { Badge, Field } from "@/components/ui";
import { createLeadAction } from "@/lib/actions";
import { requireStaff } from "@/lib/guard";
import { groupLeads, isLeadOpen, todayInColombo } from "@/lib/logic";
import { getSnapshot } from "@/lib/repo";

export const metadata: Metadata = { title: "Follow-ups" };

export default async function LeadsPage({ searchParams }: PageProps<"/leads">) {
  const staff = await requireStaff();
  const query = await searchParams;
  const q = typeof query.q === "string" ? query.q.trim() : "";
  const { leads, users } = await getSnapshot();
  const today = todayInColombo();
  const tomorrow = todayInColombo(new Date(new Date().getTime() + 86_400_000));

  const digits = q.replace(/\D/g, "");
  const found = leads.filter((l) =>
    !q || [l.name, l.phone, l.email, l.referredBy].some((v) => v.toLowerCase().includes(q.toLowerCase())) ||
    (digits.length >= 4 && l.phone.replace(/\D/g, "").includes(digits)));
  const groups = groupLeads(found, today);
  const finished = found.filter((l) => !isLeadOpen(l));

  return (
    <>
      <h1 className="text-2xl font-semibold">Follow-ups</h1>
      <p className="mt-1 text-sm text-muted">
        People you are still talking to. When someone is eligible, move them to Students.
      </p>
      <details className="mt-5" open={leads.length === 0}>
        <summary className="btn">Add contact</summary>
        <ActionForm action={createLeadAction} submitLabel="Save contact" resetOnSuccess className="card mt-3">
          <StudentFields owners={ownerOptions(users, staff)} defaultOwner={staff.email} />
          <LeadFields />
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <Field label="Next follow-up" name="nextFollowUpDate" type="date" required min={today} defaultValue={tomorrow} />
            <Field label="What to do" name="nextAction" maxLength={300} placeholder="Call about A/L results" />
          </div>
        </ActionForm>
      </details>
      <Form key={q} action="/leads" className="mt-5 flex flex-wrap items-end gap-3">
        <div className="w-full max-w-xs"><Field label="Search" name="q" type="search" defaultValue={q} placeholder="Name or phone" /></div>
        <button className="btn-quiet">Search</button>
        {q && <Link href="/leads" className="link pb-2 text-sm">Clear</Link>}
      </Form>
      <div className="mt-5 space-y-5">
        <LeadList title="Overdue" leads={groups.overdue} empty="Nobody is waiting on you." late />
        <LeadList title="Today" leads={groups.dueToday} empty="No follow-ups due today." />
        <LeadList title="Coming up" leads={groups.upcoming} empty="Nothing planned." />
        <details className="card" open={q !== "" && finished.length > 0}>
          <summary className="cursor-pointer font-semibold">Finished <span className="text-muted">({finished.length})</span></summary>
          <ul className="mt-2 divide-y divide-line text-sm">
            {finished.map((lead) => (
              <li key={lead.id} className="flex flex-wrap justify-between gap-3 py-2.5">
                <Link href={`/leads/${lead.id}`} className="link">{lead.name}</Link>
                <Badge>{lead.status}</Badge>
              </li>
            ))}
          </ul>
        </details>
      </div>
    </>
  );
}
