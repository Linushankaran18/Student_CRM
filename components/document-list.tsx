import { addDocumentAction, updateDocumentAction } from "@/lib/actions";
import { DOC_STATUSES, type StudentDocument } from "@/lib/constants";
import { formatDate, isExpired, isIsoDate, needsAttention } from "@/lib/logic";
import { versionOf } from "@/lib/repo";
import { ActionForm } from "./action-form";
import { Badge, Field, SafeLink, Select } from "./ui";

export function DocumentList({ applicationId, documents, today }: {
  applicationId: string; documents: StudentDocument[]; today: string;
}) {
  const waiting = documents.filter(needsAttention).length;
  return (
    <div className="mt-5 border-t border-line pt-4">
      <h4 className="text-sm font-semibold">
        Documents{" "}
        <span className="font-normal text-muted">
          {documents.length === 0 ? "none on this application" : waiting ? `${waiting} of ${documents.length} still needed` : "all in"}
        </span>
      </h4>
      <ul className="mt-2 divide-y divide-line">
        {documents.map((doc) => (
          <li key={doc.id} className="py-2">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
              <span className="min-w-40 flex-1">{doc.docType}</span>
              <SafeLink href={doc.driveLink}>Open file</SafeLink>
              {doc.expiryDate && <span className="text-xs text-muted">Expires {formatDate(doc.expiryDate)}</span>}
              {isExpired(doc, today) && <Badge>Expired</Badge>}
              <Badge>{doc.status}</Badge>
            </div>
            <details className="mt-1">
              <summary className="link cursor-pointer text-xs" aria-label={`Update ${doc.docType}`}>Update</summary>
              <ActionForm action={updateDocumentAction} version={versionOf(doc)} submitLabel="Save document" quiet className="mt-3 rounded-md bg-paper p-4">
                <input type="hidden" name="id" value={doc.id} />
                <div className="grid gap-4 sm:grid-cols-2">
                  <Select label="Status" name="status" required options={DOC_STATUSES} defaultValue={doc.status} />
                  <Field label="Expiry date" hint="if any" name="expiryDate" type="date" defaultValue={isIsoDate(doc.expiryDate) ? doc.expiryDate : ""} />
                  <div className="sm:col-span-2">
                    <Field label="Google Drive link" name="driveLink" type="url" maxLength={2000} defaultValue={doc.driveLink} placeholder="https://drive.google.com/…" />
                  </div>
                </div>
              </ActionForm>
            </details>
          </li>
        ))}
      </ul>
      <details className="mt-2">
        <summary className="link cursor-pointer text-sm">Add a document to this list</summary>
        <ActionForm action={addDocumentAction} submitLabel="Add document" quiet resetOnSuccess className="mt-3">
          <input type="hidden" name="applicationId" value={applicationId} />
          <Field label="Document name" name="docType" required maxLength={100} />
        </ActionForm>
      </details>
    </div>
  );
}
