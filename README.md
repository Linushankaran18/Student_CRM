# Student CRM

A follow-up tool for a study-abroad consultancy. Next.js on Vercel, Google Sheets as the
database, Google Drive for files (the CRM stores links only).

## Set up

1. **Install**: `npm install`, then copy `.env.example` to `.env.local`.
2. **Google Cloud**: create a project at console.cloud.google.com and enable the **Google Sheets API**.
3. **Service account** (how the CRM reads the Sheet): create one and download a JSON key. Copy
   `client_email` and `private_key` into `.env.local`, then delete the file.
4. **Sheet**: create an empty Google Sheet and share it with the service account's email as
   **Editor**. Keep general access on **Restricted**. Put the Sheet's ID in `GOOGLE_SHEET_ID`.
5. **Sign-in**: set up the OAuth consent screen, then create an OAuth client of type *Web application*
   with this redirect address: `http://localhost:3000/api/auth/callback/google`.
   Fill in `AUTH_GOOGLE_ID` and `AUTH_GOOGLE_SECRET`.
6. Run `npx auth secret` for `AUTH_SECRET`, and put your own email in `ADMIN_EMAILS`.
7. `npm run setup-sheet` creates the tabs, headers and starter checklists. Safe to run again.
8. `npm run dev`, then open http://localhost:3000.

**Vercel**: import the repository, add the same variables under Settings > Environment Variables,
and add `https://YOUR-DOMAIN/api/auth/callback/google` to the OAuth client. Preview addresses
change on every build, so Google sign-in works only on addresses you have registered.

**Before real use**: the starter checklists are a rough guide, not visa advice. Compare each one
with the country's official site and edit it in Settings.

## Demo mode (no sign-in)

Put `DISABLE_SIGN_IN=true` in `.env.local` and run `npm run dev`. The CRM opens without sign-in and
uses made-up data held in memory. It never touches the real Sheet, and production builds ignore it.
Set it to `false` to go back to Google sign-in.

## Commands

| Command | What it does |
| --- | --- |
| `npm run dev` | Run on your computer |
| `npm test` | Test the rules and the data layer against a pretend Sheet |
| `npm run typecheck` / `npm run lint` | Find mistakes without running the app |
| `npm run build` | Production build |

## Where things are

| File | Job |
| --- | --- |
| `lib/repo.ts` | The only file that talks to Google Sheets |
| `lib/logic.ts` | Business rules: checklist reuse, due dates, filters |
| `lib/schemas.ts` | What counts as valid input |
| `lib/guard.ts` | `requireStaff()` and `requireAdmin()` |
| `lib/actions.ts` | Every save: check sign-in, validate, call the repo |
| `app/(staff)/` | The screens |

## Contacts and students

On **Follow-ups**, use **Add feedback** after each call. The board only changes the status; it never
changes the follow-up date.

New people go in **Follow-ups** (the `Leads` tab). An open contact must always have a next follow-up
date, so nobody is forgotten. When their status is Eligible, **Move to Students** creates the student
and first application. The student keeps the contact's `id`, which links both records and their history.

If your Sheet was set up before this feature, run `npm run setup-sheet` again to add the `Leads` tab.

## Rules for editing the Sheet by hand

- Do not rename, move or insert columns. The CRM stops with an error if a header is wrong.
- Sorting rows is safe while nobody is saving. Do not change anything in an `id` column.
- Write dates as `YYYY-MM-DD`.
- Hand edits do not change `updatedAt`, so the CRM cannot detect them as conflicts, and they are
  not recorded in Activities. Prefer the CRM.
- Never enter passport numbers. The CRM blocks some that look like one, but it cannot catch them all.

## Known limits

- **Simultaneous saves**: Sheets has no "save only if unchanged". The CRM checks just before
  writing, which leaves a gap of well under a second in which two saves, or a save and a sort, could
  collide.
- **Quota**: Google allows 60 reads and 60 writes a minute for the service account, shared by all
  staff. A page view uses 1 or 2 reads; a save uses about 5 reads and 2 writes.
- **Size**: each page reads whole tabs. When pages feel slow, move to Postgres.
- **Access**: every active member of staff can see every student.

To move to Postgres, rewrite `lib/repo.ts`, keep its exported function names, and do each save in a
transaction.
