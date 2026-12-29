"use client";
import Link from "next/link";
import { startTransition, useOptimistic, useState } from "react";
import { logFollowUpAction, setLeadStatusAction } from "@/lib/actions";
import { COUNTRIES, LEAD_MOVED, LEAD_OPEN_STATUSES, LEAD_SOURCES, LEAD_STATUSES, type Lead } from "@/lib/constants";
import { filterLeads, formatDate, groupLeads, isLeadOpen, whatsappNumber, type LeadFilters } from "@/lib/logic";
import { ActionForm } from "./action-form";
import { FeedbackFields } from "./feedback-fields";
import { Badge } from "./ui";

export type LeadItem = Lead & { version: string; feedback: string };
type Message = { ok: boolean; text: string };
type CardProps = { lead: LeadItem; today: string; onDone: (message: Message) => void };

const EMPTY: LeadFilters = { q: "", status: "", source: "", country: "", owner: "" };

function LeadCard({ lead, today, onDone, compact }: CardProps & { compact?: boolean }) {
  const [adding, setAdding] = useState(false);
  const late = isLeadOpen(lead) && lead.nextFollowUpDate < today;
  const whatsapp = whatsappNumber(lead.phone);
  return (
    <>
      <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-1">
        <div className="min-w-0">
          <Link href={`/leads/${lead.id}`} draggable={false} className="link">{lead.name}</Link>
          <span className="text-muted"> · {lead.phone}{lead.country && ` · ${lead.country}`} · {lead.source}</span>
          {isLeadOpen(lead) && <p>{lead.nextAction || "Get in touch"}</p>}
          {lead.feedback && <p className="line-clamp-2 break-words text-muted">Last feedback: {lead.feedback}</p>}
        </div>
        <div className="flex items-center gap-3">
          {!compact && <Badge>{lead.status}</Badge>}
          {isLeadOpen(lead) && (
            <span className={late ? "font-medium text-red-700" : "text-muted"}>
              {formatDate(lead.nextFollowUpDate) || "No date"}{late && compact && " (overdue)"}
            </span>
          )}
        </div>
      </div>
      <div className="mt-2 flex flex-wrap gap-2">
        {lead.status !== LEAD_MOVED && (
          <button type="button" className="btn-small" aria-expanded={adding} aria-label={`Add feedback for ${lead.name}`}
            onClick={() => setAdding(!adding)}>{adding ? "Cancel" : "Add feedback"}</button>
        )}
        <a className="btn-small" draggable={false} href={`tel:${lead.phone.replace(/[^\d+]/g, "")}`} aria-label={`Call ${lead.name}`}>Call</a>
        {whatsapp && (
          <a className="btn-small" draggable={false} href={`https://wa.me/${whatsapp}`} target="_blank" rel="noopener noreferrer"
            aria-label={`WhatsApp ${lead.name}`}>WhatsApp</a>
        )}
        {lead.status === "Eligible" && <Link href={`/leads/${lead.id}?move=1`} draggable={false} className="btn-small">Move to Students</Link>}
        {lead.status === LEAD_MOVED && <Link href={`/students/${lead.id}`} className="btn-small">Open student</Link>}
      </div>
      {adding && (
        <ActionForm action={logFollowUpAction} version={lead.version} submitLabel="Save feedback" className="mt-3 rounded-md bg-paper p-4"
          onSuccess={(text) => { setAdding(false); onDone({ ok: true, text: `${lead.name}: ${text}` }); }}>
          <input type="hidden" name="id" value={lead.id} />
          <FeedbackFields status={lead.status} nextFollowUpDate={lead.nextFollowUpDate} today={today} />
        </ActionForm>
      )}
    </>
  );
}

function Board({ leads, today, onDone }: { leads: LeadItem[]; today: string; onDone: CardProps["onDone"] }) {
  const [over, setOver] = useState("");
  // Shows the card in its new column at once. If the save fails, it goes back by itself.
  const [shown, showMove] = useOptimistic(leads, (current, move: { id: string; status: string }) =>
    current.map((l) => (l.id === move.id ? { ...l, status: move.status } : l)));

  function move(id: string, status: string) {
    const lead = leads.find((l) => l.id === id);
    if (!lead || lead.status === status) return;
    startTransition(async () => {
      showMove({ id, status });
      const data = new FormData();
      data.set("id", id);
      data.set("version", lead.version);
      data.set("status", status);
      const result = await setLeadStatusAction(data);
      onDone({ ok: result.ok, text: `${lead.name}: ${result.message}` });
    });
  }

  return (
    <div className="grid gap-4 lg:grid-cols-3">
      {LEAD_OPEN_STATUSES.map((status) => {
        const cards = shown.filter((l) => l.status === status)
          .sort((a, b) => a.nextFollowUpDate.localeCompare(b.nextFollowUpDate));
        return (
          <section key={status} aria-label={status}
            className={`rounded-lg border p-3 transition-colors ${over === status ? "border-brand bg-brand-soft" : "border-line bg-stone-100"}`}
            onDragOver={(e) => { e.preventDefault(); setOver(status); }}
            onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setOver(""); }}
            onDrop={(e) => { e.preventDefault(); setOver(""); move(e.dataTransfer.getData("text/plain"), status); }}>
            <h2 className="px-1 font-semibold">{status} <span className="text-muted">({cards.length})</span></h2>
            <ul className="mt-3 min-h-16 space-y-3">
              {cards.map((lead) => (
                <li key={lead.id} className="lead-card rounded-md border border-line bg-white p-3 text-sm">
                  <div draggable className="cursor-grab"
                    onDragStart={(e) => { e.dataTransfer.setData("text/plain", lead.id); e.dataTransfer.effectAllowed = "move"; }}>
                    <span aria-hidden="true" className="float-right pl-2 text-muted">⠿</span>
                    <p className="text-xs text-muted">Drag to move</p>
                  </div>
                  <LeadCard lead={lead} today={today} onDone={onDone} compact />
                  {/* Dragging does not work on phones or with a keyboard. This does. */}
                  <label className="mt-3 flex items-center gap-2 text-xs text-muted">
                    Move to
                    <select className="rounded border border-line bg-white px-2 py-1 text-ink" value={status}
                      aria-label={`Move ${lead.name} to`} onChange={(e) => move(lead.id, e.target.value)}>
                      {LEAD_OPEN_STATUSES.map((s) => <option key={s}>{s}</option>)}
                    </select>
                  </label>
                </li>
              ))}
            </ul>
          </section>
        );
      })}
    </div>
  );
}

export function LeadsWorkspace({ leads, owners, today }: {
  leads: LeadItem[]; owners: { value: string; label: string }[]; today: string;
}) {
  const [filters, setFilters] = useState(EMPTY);
  const [view, setView] = useState<"list" | "board">("list");
  const [message, setMessage] = useState<Message | null>(null);

  const found = filterLeads(leads, filters);
  const groups = groupLeads(found, today);
  const finished = found.filter((l) => !isLeadOpen(l));
  const filtering = Object.values(filters).some(Boolean);
  const set = (key: keyof LeadFilters) => (e: { target: { value: string } }) =>
    setFilters((f) => ({ ...f, [key]: e.target.value }));
  const choices = [
    ["status", "Status", [...LEAD_STATUSES, LEAD_MOVED].map((v) => ({ value: v, label: v }))],
    ["source", "Came from", LEAD_SOURCES.map((v) => ({ value: v, label: v }))],
    ["country", "Country", COUNTRIES.map((v) => ({ value: v, label: v }))],
    ["owner", "Counsellor", owners],
  ] as const;

  const list = (title: string, items: LeadItem[], empty: string, late = false) => (
    <section className="card">
      <h2 className="font-semibold">
        {title} <span className={late && items.length ? "text-red-700" : "text-muted"}>({items.length})</span>
      </h2>
      {items.length === 0 && <p className="mt-2 text-sm text-muted">{filtering ? "No matches." : empty}</p>}
      <ul className="mt-2 divide-y divide-line">
        {items.map((lead) => (
          <li key={lead.id} className="py-3 text-sm"><LeadCard lead={lead} today={today} onDone={setMessage} /></li>
        ))}
      </ul>
    </section>
  );

  return (
    <>
      <div className="card mt-5">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
          <label className="label">
            Search
            <input type="search" className="field" placeholder="Name, phone, referrer" value={filters.q} onChange={set("q")} />
          </label>
          {choices.map(([key, label, options]) => (
            <label key={key} className="label">
              {label}
              <select className="field" value={filters[key]} onChange={set(key)}>
                <option value="">Any</option>
                {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
              </select>
            </label>
          ))}
        </div>
        <div className="mt-4 flex flex-wrap items-center gap-4 text-sm">
          <div role="group" aria-label="View" className="flex gap-2">
            {(["list", "board"] as const).map((v) => (
              <button key={v} type="button" aria-pressed={view === v} onClick={() => setView(v)}
                className={view === v ? "btn" : "btn-quiet"}>{v === "list" ? "List" : "Board"}</button>
            ))}
          </div>
          <span role="status" className="text-muted">{found.length} of {leads.length} contacts</span>
          {filtering && <button type="button" className="link cursor-pointer" onClick={() => setFilters(EMPTY)}>Clear filters</button>}
        </div>
      </div>
      <p role={message && !message.ok ? "alert" : "status"}
        className={message ? `mt-4 rounded-md px-3 py-2 text-sm ${message.ok ? "bg-brand-soft text-brand-dark" : "bg-red-50 text-red-800"}` : ""}>
        {message?.ok && <span key={message.text} className="pop mr-1 inline-block" aria-hidden="true">✓</span>}
        {message?.text}
      </p>
      <div className="mt-5 space-y-5">
        {view === "board" ? <Board leads={found} today={today} onDone={setMessage} /> : (
          <>
            {list("Overdue", groups.overdue, "Nobody is waiting on you.", true)}
            {list("Today", groups.dueToday, "No follow-ups due today.")}
            {list("Coming up", groups.upcoming, "Nothing planned.")}
          </>
        )}
        {(finished.length > 0 || !filtering) && list("Finished", finished, "Nobody yet.")}
      </div>
    </>
  );
}
