import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { signIn } from "@/auth";
import { demoMode } from "@/lib/demo";
import { missingSettings } from "@/lib/setup-check";

export const metadata: Metadata = { title: "Sign in" };

const MESSAGES: Record<string, string> = {
  AccessDenied:
    "That Google account is not on the staff list. Ask an admin to add you, or choose another account.",
  StaffListUnavailable:
    "Google sign-in worked, but the CRM could not read the staff list in the Google Sheet. An admin should check the server log.",
  Configuration: "Sign-in is not set up correctly. An admin should check the server log.",
};

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  if (demoMode()) redirect("/");
  const { error } = await searchParams;
  const message =
    typeof error === "string"
      ? (MESSAGES[error] ?? "Sign-in did not work. Please try again.")
      : null;

  const missing = missingSettings();

  async function signInWithGoogle() {
    "use server";
    await signIn("google", { redirectTo: "/" });
  }

  return (
    <main className="mx-auto flex min-h-screen max-w-sm flex-col justify-center px-6">
      <h1 className="text-2xl font-semibold">Student CRM</h1>
      <p className="mt-2 text-sm text-muted">Staff only. Sign in with your work Google account.</p>
      {message && (
        <p role="alert" className="mt-5 rounded-md bg-red-50 px-3 py-2 text-sm text-red-800">
          {message}
        </p>
      )}
      {missing.length > 0 ? (
        <div role="alert" className="mt-6 rounded-md bg-amber-100 px-3 py-2 text-sm text-amber-900">
          <p className="font-medium">Setup is not finished.</p>
          {process.env.NODE_ENV === "development" ? (
            <>
              <p className="mt-1">Fill these in .env.local (see README.md):</p>
              <ul className="mt-1 list-disc pl-5">{missing.map((name) => <li key={name}>{name}</li>)}</ul>
            </>
          ) : (
            <p className="mt-1">An admin needs to add the missing environment variables.</p>
          )}
        </div>
      ) : (
        <form action={signInWithGoogle} className="mt-6">
          <button className="btn w-full">Sign in with Google</button>
        </form>
      )}
    </main>
  );
}
