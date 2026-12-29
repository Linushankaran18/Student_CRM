import type { Metadata } from "next";
import Link from "next/link";
import { KineticText } from "@/components/kinetic";
import { LeadList } from "@/components/lead-list";
import { requireStaff } from "@/lib/guard";
import { buildDashboard, formatDate, groupLeads, todayInColombo, type FollowUp } from "@/lib/logic";
import { getSnapshot } from "@/lib/repo";

export const metadata: Metadata = { title: "Dashboard" };

const profileLink = ({ app, student }: FollowUp) => `/students/${student.id}#${app.id}`;

function FollowUps({ id, title, items, empty, late }: {
  id?: string; title: string; items: FollowUp[]; empty: string; late?: boolean;
}) {
  return (
    <section id={id} className="card h-full">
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

function Stat({ href, label, count, late }: { href: string; label: string; count: number; late?: boolean }) {
  return (
    <Link href={href} className="tile-link col-span-2 flex flex-col justify-between gap-2 max-sm:p-3 lg:col-span-1">
      <span className="text-sm text-muted">{label}</span>
      <span className={`text-4xl font-semibold tabular-nums ${late && count > 0 ? "text-red-700" : ""}`}>
        <KineticText text={String(count)} />
      </span>
    </Link>
  );
}

function Counts({ title, items }: { title: string; items: { label: string; count: number }[] }) {
  const largest = Math.max(1, ...items.map((i) => i.count));
  return (
    <section className="card h-full">
      <h2 className="font-semibold">{title}</h2>
      <ul className="mt-3 space-y-2.5 text-sm">
        {items.map(({ label, count }) => (
          <li key={label}>
            <div className="flex justify-between"><span>{label}</span><span className="tabular-nums">{count}</span></div>
            <div className="mt-1 h-1.5 rounded-full bg-paper" aria-hidden="true">
              <div className="bar h-full rounded-full bg-brand" style={{ width: `${(count / largest) * 100}%` }} />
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

  const due = contactsDue.length + board.overdue.length + board.dueToday.length;
  const headline =
    due === 0 ? "Nothing is due. You are up to date."
    : due === 1 ? "1 follow-up needs you today."
    : `${due} follow-ups need you today.`;

  // Bento grid: bigger tiles matter more. On a phone they stack in this same order.
  return (
    <div className="grid grid-cols-6 gap-3 sm:gap-4">
      <header className="glass flex flex-col justify-between gap-6 rounded-lg p-6 col-span-6 lg:col-span-3">
        <div className="flex flex-wrap items-center justify-between gap-3 text-sm">
          <p className="text-muted">Today, {formatDate(today)}</p>
          <nav aria-label="Whose work" className="flex gap-4">
            <Link href="/" className={tab(!mine)} aria-current={!mine ? "page" : undefined}>Everyone</Link>
            <Link href="/?show=mine" className={tab(mine)} aria-current={mine ? "page" : undefined}>Mine</Link>
          </nav>
        </div>
        <h1 key={headline} className="text-3xl font-semibold tracking-tight sm:text-4xl"><KineticText text={headline} /></h1>
      </header>
      <Stat href="/leads" label="Contacts waiting" count={contactsDue.length} late={contacts.overdue.length > 0} />
      <Stat href="#students-overdue" label="Late students" count={board.overdue.length} late />
      <Stat href="/students" label="Open applications" count={board.openCount} />

      <div className="col-span-6 lg:col-span-4">
        <LeadList title="Contacts to follow up" leads={contactsDue} empty="No contacts are waiting." today={today} />
      </div>
      <div className="col-span-6 sm:col-span-3 lg:col-span-2">
        <FollowUps id="students-overdue" title="Students overdue" items={board.overdue} empty="Nothing is overdue." late />
      </div>
      <div className="col-span-6 sm:col-span-3 lg:col-span-2">
        <FollowUps title="Students due today" items={board.dueToday} empty="Nothing is due today." />
      </div>
      <div className="col-span-6 sm:col-span-3 lg:col-span-2 lg:col-start-5 lg:row-span-2 lg:row-start-2">
        <Counts title="Open applications by stage" items={board.byStage} />
      </div>
      <section className="card col-span-6 lg:col-span-4">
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
      <div className="col-span-6 sm:col-span-3 lg:col-span-2"><Counts title="Open applications by partner" items={board.byPartner} /></div>
      {board.noDate.length > 0 && (
        <div className="col-span-6">
          <FollowUps title="Active with no follow-up date" items={board.noDate} empty="" />
        </div>
      )}
    </div>
  );
}
