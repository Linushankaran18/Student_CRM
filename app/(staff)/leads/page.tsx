import type { Metadata } from "next";
import { ActionForm } from "@/components/action-form";
import { LeadsWorkspace } from "@/components/leads-workspace";
import { LeadFields, ownerOptions, StudentFields } from "@/components/student-fields";
import { Field } from "@/components/ui";
import { createLeadAction } from "@/lib/actions";
import { LEAD_MOVED } from "@/lib/constants";
import { requireStaff } from "@/lib/guard";
import { addDays, todayInColombo } from "@/lib/logic";
import { getLatestFeedback, getSnapshot, versionOf } from "@/lib/repo";

export const metadata: Metadata = { title: "Follow-ups" };

export default async function LeadsPage() {
  const staff = await requireStaff();
  const { leads, users } = await getSnapshot();
  const feedback = await getLatestFeedback();
  const today = todayInColombo();
  const items = leads.map((lead) => ({
    ...lead, version: versionOf(lead), // After the move, new entries are about the student, not the contact.
    feedback: lead.status === LEAD_MOVED ? "" : (feedback.get(lead.id) ?? ""),
  }));

  return (
    <>
      <h1 className="text-2xl font-semibold">Follow-ups</h1>
      <p className="mt-1 text-sm text-muted">
        People you are still talking to. When someone is eligible, move them to Students.
      </p>
      <details className="mt-5">
        <summary className="btn">Add contact</summary>
        <ActionForm action={createLeadAction} submitLabel="Save contact" resetOnSuccess className="card mt-3">
          <StudentFields owners={ownerOptions(users, staff)} defaultOwner={staff.email} />
          <LeadFields />
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <Field label="Next follow-up" name="nextFollowUpDate" type="date" required min={today} defaultValue={addDays(today, 1)} />
            <Field label="What to do" name="nextAction" maxLength={300} placeholder="Call about A/L results" />
          </div>
        </ActionForm>
      </details>
      <LeadsWorkspace leads={items} owners={ownerOptions(users)} today={today} />
    </>
  );
}
