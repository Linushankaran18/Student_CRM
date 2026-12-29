"use client";
import { useEffect } from "react";

export default function AppErrorPage({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => console.error(error), [error]);
  return (
    <main className="card mx-auto mt-16 max-w-lg">
      <h1 className="text-lg font-semibold">This page could not load</h1>
      <p className="mt-2 text-sm text-muted">
        Google Sheets may be busy. Wait a minute and try again. If it keeps happening, an admin
        should check the server log and that nobody has moved a column in the Sheet.
      </p>
      <button className="btn mt-4" onClick={() => retry()}>Try again</button>
    </main>
  );
}
