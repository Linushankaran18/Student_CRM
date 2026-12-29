import Link from "next/link";
import type { Lead } from "@/lib/constants";
import { formatDate } from "@/lib/logic";
import { Badge } from "./ui";

export function LeadList({ title, leads, empty, today }: {
  title: string; leads: Lead[]; empty: string; today: string;
}) {
  const isLate = (lead: Lead) => lead.nextFollowUpDate < today;
  return (
    <section className="card h-full">
      <h2 className="font-semibold">
        {title} <span className={leads.some(isLate) ? "text-red-700" : "text-muted"}>({leads.length})</span>
      </h2>
      {leads.length === 0 && <p className="mt-2 text-sm text-muted">{empty}</p>}
      <ul className="mt-2 divide-y divide-line">
        {leads.map((lead) => (
          <li key={lead.id} className="flex flex-wrap items-start justify-between gap-x-4 gap-y-1 py-2.5 text-sm">
            <div className="min-w-0">
              <Link href={`/leads/${lead.id}`} className="link">{lead.name}</Link>
              <span className="text-muted">
                {" "}· <a href={`tel:${lead.phone.replace(/[^\d+]/g, "")}`}>{lead.phone}</a>
                {lead.country && ` · ${lead.country}`}
              </span>
              <p>{lead.nextAction || "Get in touch"}</p>
            </div>
            <div className="flex items-center gap-3">
              <Badge>{lead.status}</Badge>
              <span className={isLate(lead) ? "text-red-700" : "text-muted"}>{formatDate(lead.nextFollowUpDate) || "No date"}</span>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
