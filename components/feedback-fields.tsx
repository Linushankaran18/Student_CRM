"use client";
import { useState } from "react";
import { LEAD_STATUSES } from "@/lib/constants";
import { addDays, isLeadOpen } from "@/lib/logic";

// One tap fills in the usual words, status and next date. Everything stays editable.
const QUICK: { label: string; days: number; status?: string }[] = [
  { label: "No answer", days: 1 },
  { label: "Asked to call later", days: 3 },
  { label: "Interested", days: 2, status: "In contact" },
  { label: "Waiting for results", days: 14, status: "In contact" },
  { label: "Not interested", days: 0, status: "Not interested" },
];
const DATES = [["Tomorrow", 1], ["3 days", 3], ["1 week", 7], ["1 month", 30]] as const;

export function FeedbackFields({ status: current, nextFollowUpDate, today }: {
  status: string; nextFollowUpDate: string; today: string;
}) {
  const [note, setNote] = useState("");
  const [status, setStatus] = useState(current === "New" ? "In contact" : current);
  const [date, setDate] = useState(nextFollowUpDate > today ? nextFollowUpDate : "");
  const open = isLeadOpen({ status });

  return (
    <div className="space-y-4">
      <div role="group" aria-label="Quick feedback" className="flex flex-wrap gap-2">
        {QUICK.map((q) => (
          <button key={q.label} type="button" className="btn-small" onClick={() => {
            // Add to what is already typed, never replace it.
            setNote((n) => (n.includes(q.label) ? n : n.trim() ? `${n.trim()}. ${q.label}` : q.label));
            if (q.status) setStatus(q.status);
            if (q.days) setDate(addDays(today, q.days));
          }}>{q.label}</button>
        ))}
      </div>
      <label className="label">
        Feedback
        <textarea name="note" required maxLength={2000} rows={2} className="field" value={note}
          placeholder="What did they say?" onChange={(e) => setNote(e.target.value)} />
      </label>
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="label">
          Status
          <select name="status" required className="field" value={status} onChange={(e) => setStatus(e.target.value)}>
            {!(LEAD_STATUSES as readonly string[]).includes(status) && <option value={status}>{status || "Choose…"}</option>}
            {LEAD_STATUSES.map((s) => <option key={s}>{s}</option>)}
          </select>
        </label>
        {open ? (
          <div>
            <label className="label">
              Next follow-up
              <input name="nextFollowUpDate" type="date" required min={today} className="field" value={date}
                onChange={(e) => setDate(e.target.value)} />
            </label>
            <div role="group" aria-label="Quick dates" className="mt-2 flex flex-wrap gap-2">
              {DATES.map(([label, days]) => (
                <button key={label} type="button" className="btn-small" onClick={() => setDate(addDays(today, days))}>{label}</button>
              ))}
            </div>
          </div>
        ) : (
          <p className="self-end pb-2 text-sm text-muted">
            <input type="hidden" name="nextFollowUpDate" value="" />
            Finished, so no more reminders.
          </p>
        )}
      </div>
      {open ? (
        <label className="label">
          What to do next <span className="font-normal text-muted">(optional)</span>
          <input name="nextAction" maxLength={300} className="field" />
        </label>
      ) : <input type="hidden" name="nextAction" value="" />}
    </div>
  );
}
