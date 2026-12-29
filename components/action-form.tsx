"use client";
import { startTransition, useActionState, useRef, type ReactNode, type SubmitEvent } from "react";
import type { ActionResult } from "@/lib/action-result";

type Props = {
  action: (formData: FormData) => Promise<ActionResult>;
  submitLabel: string;
  /** Identifies the data these fields were filled from. Sent back with the save. */
  version?: string;
  /** Empty the form after a successful save. For "add another" forms. */
  resetOnSuccess?: boolean;
  quiet?: boolean;
  onSuccess?: (message: string) => void;
  className?: string;
  children: ReactNode;
};

export function ActionForm({ action, submitLabel, version, resetOnSuccess, quiet, onSuccess, className, children }: Props) {
  const form = useRef<HTMLFormElement>(null);
  const [result, submit, pending] = useActionState(
    async (_previous: ActionResult | null, formData: FormData) => {
      const next = await action(formData);
      if (next?.ok && resetOnSuccess) form.current?.reset();
      if (next?.ok) onSuccess?.(next.message);
      return next;
    },
    null,
  );

  // Submitting by hand stops React clearing the form, so a typing mistake does
  // not cost someone everything they typed.
  function onSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const formData = new FormData(event.currentTarget);
    startTransition(() => submit(formData));
  }

  return (
    <form ref={form} onSubmit={onSubmit} className={className}>
      {/* A new version rebuilds the fields. Otherwise old values could be sent
          with a new version, and quietly overwrite a colleague's change. */}
      <div key={version}>
        {version && <input type="hidden" name="version" value={version} />}
        {children}
      </div>
      <div className="mt-4 flex flex-wrap items-center gap-3">
        <button className={quiet ? "btn-quiet" : "btn"} disabled={pending}>
          {pending && <span className="spinner" aria-hidden="true" />}
          {pending ? "Saving…" : submitLabel}
        </button>
        <p
          role={result && !result.ok ? "alert" : "status"}
          className={`whitespace-pre-line text-sm ${result?.ok ? "text-brand" : "text-red-700"}`}
        >
          {!pending && result?.ok && <span className="pop mr-1 inline-block" aria-hidden="true">✓</span>}
          {!pending && result?.message}
        </p>
        {!pending && result?.conflict && (
          <button type="button" className="btn-quiet" onClick={() => window.location.reload()}>
            Reload page
          </button>
        )}
      </div>
    </form>
  );
}
