import type { Metadata } from "next";
import { ActionForm } from "@/components/action-form";
import { Field, Select } from "@/components/ui";
import {
  addChecklistItemAction, addUserAction, removeChecklistItemAction, updateUserAction,
} from "@/lib/actions";
import { COUNTRIES, ROLES } from "@/lib/constants";
import { requireAdmin } from "@/lib/guard";
import { getSnapshot, versionOf } from "@/lib/repo";

export const metadata: Metadata = { title: "Settings" };

export default async function SettingsPage() {
  await requireAdmin();
  const { checklists, users } = await getSnapshot();
  return (
    <>
      <h1 className="text-2xl font-semibold">Settings</h1>
      <div className="mt-6 grid items-start gap-8 lg:grid-cols-2">
        <section>
          <h2 className="text-lg font-semibold">Document checklists</h2>
          <p className="mt-1 text-sm text-muted">
            Changes apply to new applications only. Check each country&apos;s official visa site
            before relying on a list.
          </p>
          <div className="mt-4 space-y-3">
            {COUNTRIES.map((country) => {
              const items = checklists.filter((c) => c.country === country);
              return (
                <details key={country} className="card">
                  <summary className="cursor-pointer font-medium">
                    {country} <span className="font-normal text-muted">({items.length})</span>
                  </summary>
                  <ul className="mt-3 divide-y divide-line">
                    {items.map((item) => (
                      <li key={item.docType} className="flex items-start justify-between gap-3 py-2 text-sm">
                        <span className="pt-2">{item.docType}</span>
                        <ActionForm action={removeChecklistItemAction} submitLabel="Remove" quiet className="[&>div]:mt-0">
                          <input type="hidden" name="country" value={item.country} />
                          <input type="hidden" name="docType" value={item.docType} />
                        </ActionForm>
                      </li>
                    ))}
                  </ul>
                  <ActionForm action={addChecklistItemAction} submitLabel="Add document" quiet resetOnSuccess className="mt-3">
                    <input type="hidden" name="country" value={country} />
                    <Field label={`New document for ${country}`} name="docType" required maxLength={100} />
                  </ActionForm>
                </details>
              );
            })}
          </div>
        </section>

        <section>
          <h2 className="text-lg font-semibold">Staff</h2>
          <p className="mt-1 text-sm text-muted">
            Only people listed as active can sign in. Set someone to inactive when they leave. Their history stays.
          </p>
          <div className="mt-4 space-y-3">
            {users.map((user) => (
              <details key={user.email} className="card">
                <summary className="cursor-pointer">
                  <span className="btn-small float-right">Edit</span>
                  <span className="font-medium">{user.name || user.email}</span>{" "}
                  <span className="text-sm text-muted">
                    {user.role}{user.active.trim().toUpperCase() !== "TRUE" && ", inactive"}
                  </span>
                </summary>
                <p className="mt-2 text-sm text-muted">{user.email}</p>
                <ActionForm action={updateUserAction} version={versionOf(user)} submitLabel="Save" quiet className="mt-3">
                  <input type="hidden" name="id" value={user.email} />
                  <div className="grid gap-4 sm:grid-cols-3">
                    <Field label="Name" name="name" required maxLength={120} defaultValue={user.name} />
                    <Select label="Role" name="role" required options={ROLES} defaultValue={user.role.trim().toLowerCase()} />
                    <Select label="Access" name="active" required
                      options={[{ value: "TRUE", label: "Active" }, { value: "FALSE", label: "Inactive" }]}
                      defaultValue={user.active.trim().toUpperCase() === "TRUE" ? "TRUE" : "FALSE"} />
                  </div>
                </ActionForm>
              </details>
            ))}
            <ActionForm action={addUserAction} submitLabel="Add staff member" resetOnSuccess className="card">
              <h3 className="mb-3 font-medium">Add staff member</h3>
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Google account email" name="email" type="email" required />
                <Field label="Name" name="name" required maxLength={120} />
                <Select label="Role" name="role" required options={ROLES} defaultValue="counsellor" />
              </div>
            </ActionForm>
          </div>
        </section>
      </div>
    </>
  );
}
