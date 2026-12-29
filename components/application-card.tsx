import Link from "next/link";
import type { Application, StudentDocument } from "@/lib/constants";
import { updateApplicationAction } from "@/lib/actions";
import { formatDate, isIsoDate, isOpen } from "@/lib/logic";
import { versionOf } from "@/lib/repo";
import { ActionForm } from "./action-form";
import { DocumentList } from "./document-list";
import { ApplicationFields } from "./student-fields";
import { Badge, Progress, SafeLink } from "./ui";

export function ApplicationCard({ app, documents, today }: {
  app: Application; documents: StudentDocument[]; today: string;
}) {
  const overdue = isOpen(app) && isIsoDate(app.nextActionDate) && app.nextActionDate < today;
  return (
    <section id={app.id} className="card scroll-mt-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="text-lg font-semibold">{app.country}{app.university && ` · ${app.university}`}</h3>
          <p className="text-sm text-muted">{[app.course, app.intake].filter(Boolean).join(" · ") || "Course not chosen yet"}</p>
        </div>
        <Badge>{app.status}</Badge>
      </div>
      <div className="mt-4"><Progress stage={app.stage} /></div>
      <dl className="mt-4 grid gap-3 text-sm sm:grid-cols-2">
        <div>
          <dt className="text-muted">Next action</dt>
          <dd>
            {app.nextAction || "None set"}
            {app.nextActionDate && (
              <span className={overdue ? "font-medium text-red-700" : "text-muted"}>
                {" "}· {formatDate(app.nextActionDate)}{overdue && " (overdue)"}
              </span>
            )}
          </dd>
        </div>
        <div>
          <dt className="text-muted">Partner</dt>
          <dd>
            {[app.partner, app.partnerRef].filter(Boolean).join(" · ") || "Not set"}
            {app.sharedAt && <span className="text-muted"> · shared {formatDate(app.sharedAt)}</span>}{" "}
            <SafeLink href={app.partnerLink}>Open in portal</SafeLink>
          </dd>
        </div>
      </dl>
      <details className="mt-4 border-t border-line pt-4">
        <summary className="link cursor-pointer text-sm">Update application</summary>
        <ActionForm action={updateApplicationAction} version={versionOf(app)} submitLabel="Save application" className="mt-4">
          <input type="hidden" name="id" value={app.id} />
          <ApplicationFields app={app} />
        </ActionForm>
      </details>
      <DocumentList applicationId={app.id} documents={documents} today={today} />
      <p className="mt-4 text-sm">
        <Link href={`/applications/${app.id}/share`} className="link">Open share pack</Link>
      </p>
    </section>
  );
}
