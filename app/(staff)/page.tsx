import type { Metadata } from "next";
import Link from "next/link";
import { LeadList } from "@/components/lead-list";
import { requireStaff } from "@/lib/guard";
import { buildDashboard, formatDate, groupLeads, todayInColombo, type FollowUp } from "@/lib/logic";
import { getSnapshot } from "@/lib/repo";

export const metadata: Metadata = { title: "Dashboard" };

const profileLink = ({ app, student }: FollowUp) => `/students/${student.id}#${app.id}`;

function FollowUps({ title, items, empty, late }: { title: string; items: FollowUp[]; empty: string; late?: boolean }) {
  return (
    <section className="card">
      <h2 className="font-semibold">
        {title} <span className={late && items.length ? "text-red-700" : "text-muted"}>({items.length})</span>
      </h2>
      {items.length === 0 && <p className="mt-2 text-sm text-muted">{empty}</p>}
      <ul className="mt-2 divide-y divide-line">
        {items.map((item) => (
          <li key={item.app.id} className="flex flex-wrap justify-between gap-x-4 py-2.5 text-sm">
            <div className="min-w-0">
              <Link href={profileLink(item)} className="link">{item.student.name}</Link>
              <span className="text-muted"> · {item.app.country}</span>
              <p>{item.app.nextAction || "No action written"}</p>
            </div>
            {item.app.nextActionDate && (
              <span className={late ? "text-red-700" : "text-muted"}>{formatDate(item.app.nextActionDate)}</span>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}

function Counts({ title, items }: { title: string; items: { label: string; count: number }[] }) {
  const largest = Math.max(1, ...items.map((i) => i.count));
  return (
    <section className="card">
      <h2 className="font-semibold">{title}</h2>
      <ul className="mt-3 space-y-2.5 text-sm">
        {items.map(({ label, count }) => (
          <li key={label}>
            <div className="flex justify-between"><span>{label}</span><span className="tabular-nums">{count}</span></div>
            <div className="mt-1 h-1.5 rounded-full bg-paper" aria-hidden="true">
              <div className="h-full rounded-full bg-brand" style={{ width: `${(count / largest) * 100}%` }} />
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}

export default async function DashboardPage({ searchParams }: PageProps<"/">) {
  const staff = await requireStaff();
  const mine = (await searchParams).show === "mine";
  const today = todayInColombo();
  const data = await getSnapshot();
  const board = buildDashboard(data, today, mine ? staff.email : undefined);
  const contacts = groupLeads(data.leads, today, mine ? staff.email : undefined);
  const contactsDue = [...contacts.overdue, ...contacts.dueToday];
  const tab = (active: boolean) => (active ? "font-semibold text-ink" : "link");

  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold">Today, {formatDate(today)}</h1>
          <p className="mt-1 text-sm text-muted">{board.openCount} open applications (active or on hold)</p>
        </div>
        <nav aria-label="Whose work" className="flex gap-4 text-sm">
          <Link href="/" className={tab(!mine)} aria-current={!mine ? "page" : undefined}>Everyone</Link>
          <Link href="/?show=mine" className={tab(mine)} aria-current={mine ? "page" : undefined}>Mine</Link>
        </nav>
      </div>
      <div className="mt-6 grid gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <div className="space-y-6">
          <LeadList title="Contacts to follow up" leads={contactsDue} empty="No contacts are waiting." late={contacts.overdue.length > 0} />
          <FollowUps title="Students overdue" items={board.overdue} empty="Nothing is overdue." late />
          <FollowUps title="Students due today" items={board.dueToday} empty="Nothing is due today." />
          {board.noDate.length > 0 && (
            <FollowUps title="Active with no follow-up date" items={board.noDate} empty="" />
          )}
          <section className="card">
            <h2 className="font-semibold">Pending documents <span className="text-muted">({board.pendingDocuments.length} applications)</span></h2>
            {board.pendingDocuments.length === 0 && <p className="mt-2 text-sm text-muted">No documents are waiting.</p>}
            <ul className="mt-2 divide-y divide-line">
              {board.pendingDocuments.map((item) => (
                <li key={item.app.id} className="py-2.5 text-sm">
                  <Link href={profileLink(item)} className="link">{item.student.name}</Link>
                  <span className="text-muted"> · {item.app.country} · {item.documents.length} needed</span>
                  <p>{item.documents.map((d) => (d.status === "Rejected" ? `${d.docType} (rejected)` : d.docType)).join(", ")}</p>
                </li>
              ))}
            </ul>
          </section>
        </div>
        <div className="space-y-6">
          <Counts title="Open applications by stage" items={board.byStage} />
          <Counts title="Open applications by partner" items={board.byPartner} />
        </div>
      </div>
    </>
  );
}
