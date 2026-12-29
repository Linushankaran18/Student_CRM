import type { Metadata } from "next";
import Form from "next/form";
import Link from "next/link";
import { ownerOptions } from "@/components/student-fields";
import { Badge, Field, Select } from "@/components/ui";
import { COUNTRIES, PARTNERS, STAGES } from "@/lib/constants";
import { requireStaff } from "@/lib/guard";
import { filterStudents } from "@/lib/logic";
import { getSnapshot } from "@/lib/repo";

export const metadata: Metadata = { title: "Students" };
const PAGE_SIZE = 50;

export default async function StudentsPage({ searchParams }: PageProps<"/students">) {
  await requireStaff();
  const query = await searchParams;
  const get = (key: string) => (typeof query[key] === "string" ? (query[key] as string) : "");
  const filters = { q: get("q"), country: get("country"), stage: get("stage"), partner: get("partner"), owner: get("owner") };

  const data = await getSnapshot();
  const matches = filterStudents(data, filters);
  const pages = Math.max(1, Math.ceil(matches.length / PAGE_SIZE));
  const page = Math.min(pages, Math.max(1, Math.floor(Number(get("page"))) || 1));
  const visible = matches.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);
  const names = new Map(data.users.map((u) => [u.email.trim().toLowerCase(), u.name]));
  const pageHref = (n: number) =>
    `/students?${new URLSearchParams([...Object.entries(filters).filter(([, v]) => v), ["page", String(n)]])}`;
  const filtered = Object.values(filters).some(Boolean);

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold">Students</h1>
        <Link href="/students/new" className="btn">Add student</Link>
      </div>
      {/* The key refills the boxes when the address changes, e.g. on Clear. */}
      <Form key={JSON.stringify(filters)} action="/students" className="card mt-5">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
          <Field label="Search" name="q" type="search" defaultValue={filters.q} placeholder="Name, phone, university" />
          <Select label="Country" name="country" options={COUNTRIES} placeholder="Any" defaultValue={filters.country} />
          <Select label="Stage" name="stage" options={STAGES} placeholder="Any" defaultValue={filters.stage} />
          <Select label="Partner" name="partner" options={PARTNERS} placeholder="Any" defaultValue={filters.partner} />
          <Select label="Counsellor" name="owner" options={ownerOptions(data.users)} placeholder="Any" defaultValue={filters.owner} />
        </div>
        <div className="mt-4 flex items-center gap-4">
          <button className="btn-quiet">Apply filters</button>
          {filtered && <Link href="/students" className="link text-sm">Clear</Link>}
        </div>
      </Form>

      <p role="status" className="mt-5 text-sm text-muted">
        {matches.length} {matches.length === 1 ? "student" : "students"}{filtered && " match"}
      </p>
      {visible.length > 0 && (
        <div className="relative mt-2 overflow-x-auto rounded-lg border border-line bg-white">
          <table className="w-full min-w-[40rem]">
            <thead className="border-b border-line">
              <tr><th className="th">Student</th><th className="th">Applications</th><th className="th">Counsellor</th><th className="th"><span className="sr-only">Edit</span></th></tr>
            </thead>
            <tbody className="divide-y divide-line">
              {visible.map(({ student, applications }) => (
                <tr key={student.id}>
                  <td className="td">
                    <Link href={`/students/${student.id}`} className="link">{student.name}</Link>
                    <p className="text-muted">{student.phone}</p>
                  </td>
                  <td className="td">
                    {applications.length === 0 && <span className="text-muted">None yet</span>}
                    <ul className="space-y-1">
                      {applications.map((a) => (
                        <li key={a.id} className="flex flex-wrap items-center gap-2">
                          <span>{a.country} · {a.stage} · {a.partner}</span>
                          {a.status !== "Active" && <Badge>{a.status}</Badge>}
                        </li>
                      ))}
                    </ul>
                  </td>
                  <td className="td">{names.get(student.ownerEmail.trim().toLowerCase()) || student.ownerEmail}</td>
                  <td className="td text-right">
                    <Link href={`/students/${student.id}?edit=1`} className="btn-small" aria-label={`Edit ${student.name}`}>Edit</Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {pages > 1 && (
        <nav aria-label="Pages" className="mt-4 flex items-center gap-4 text-sm">
          {page > 1 && <Link href={pageHref(page - 1)} className="link">Previous</Link>}
          <span className="text-muted">Page {page} of {pages}</span>
          {page < pages && <Link href={pageHref(page + 1)} className="link">Next</Link>}
        </nav>
      )}
    </>
  );
}
