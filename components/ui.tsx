import type { ComponentProps, ReactNode } from "react";
import { STAGES } from "@/lib/constants";

export function Field({ label, hint, ...input }: { label: string; hint?: string } & ComponentProps<"input">) {
  return (
    <label className="label">
      {label}
      {hint && <span className="font-normal text-muted"> ({hint})</span>}
      <input className="field" {...input} />
    </label>
  );
}

export function Select({
  label, options, placeholder, defaultValue = "", ...select
}: {
  label: string;
  options: readonly (string | { value: string; label: string })[];
  placeholder?: string;
  defaultValue?: string;
} & Omit<ComponentProps<"select">, "defaultValue">) {
  const items = options.map((o) => (typeof o === "string" ? { value: o, label: o } : o));
  // Show an unexpected value from the Sheet as it is. Without this the browser
  // would quietly pick the first option, and the next save would write it.
  const unknown = defaultValue !== "" && !items.some((o) => o.value === defaultValue);
  return (
    <label className="label">
      {label}
      <select className="field" defaultValue={defaultValue} {...select}>
        {(placeholder !== undefined || defaultValue === "") && <option value="">{placeholder ?? "Choose…"}</option>}
        {unknown && <option value={defaultValue}>{defaultValue} (not recognised)</option>}
        {items.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
      </select>
    </label>
  );
}

/** Only makes https links clickable, because anyone can type anything in the Sheet. */
export function SafeLink({ href, children }: { href: string; children: ReactNode }) {
  if (!/^https:\/\//i.test(href)) return null;
  return <a href={href} target="_blank" rel="noopener noreferrer" className="link">{children}</a>;
}

const TONES: Record<string, string> = {
  Active: "bg-brand-soft text-brand-dark", Verified: "bg-brand-soft text-brand-dark",
  Received: "bg-sky-100 text-sky-900", Pending: "bg-amber-100 text-amber-900",
  Eligible: "bg-brand-soft text-brand-dark", New: "bg-sky-100 text-sky-900",
  "On hold": "bg-amber-100 text-amber-900", Rejected: "bg-red-100 text-red-900",
  "Visa refused": "bg-red-100 text-red-900", Expired: "bg-red-100 text-red-900",
};
export function Badge({ children }: { children: string }) {
  return (
    <span className={`inline-block whitespace-nowrap rounded px-2 py-0.5 text-xs font-medium ${TONES[children] ?? "bg-stone-200 text-stone-800"}`}>
      {children || "Not set"}
    </span>
  );
}

export function Progress({ stage }: { stage: string }) {
  const reached = (STAGES as readonly string[]).indexOf(stage);
  return (
    <div>
      <p className="text-sm">
        <span className="font-medium">{stage || "No stage"}</span>
        {reached >= 0 && <span className="text-muted"> · step {reached + 1} of {STAGES.length}</span>}
      </p>
      <div className="mt-2 flex gap-1" aria-hidden="true">
        {STAGES.map((s, i) => (
          <span key={s} title={s} className="h-1.5 flex-1 overflow-hidden rounded-full bg-line">
            {i <= reached && <span className="bar block h-full bg-brand" style={{ animationDelay: `${i * 60}ms` }} />}
          </span>
        ))}
      </div>
    </div>
  );
}
