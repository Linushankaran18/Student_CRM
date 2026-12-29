import type { Metadata } from "next";
import { signIn } from "@/auth";

export const metadata: Metadata = { title: "Sign in" };

const MESSAGES: Record<string, string> = {
  AccessDenied:
    "That Google account is not on the staff list. Ask an admin to add you, or choose another account.",
};

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  const { error } = await searchParams;
  const message =
    typeof error === "string"
      ? (MESSAGES[error] ?? "Sign-in did not work. Please try again.")
      : null;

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
      <form action={signInWithGoogle} className="mt-6">
        <button className="btn w-full">Sign in with Google</button>
      </form>
    </main>
  );
}
