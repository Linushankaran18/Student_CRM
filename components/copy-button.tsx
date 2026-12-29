"use client";
import { useState } from "react";

export function CopyButton({ text }: { text: string }) {
  const [message, setMessage] = useState("");
  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      setMessage("Copied.");
    } catch {
      setMessage("Your browser blocked copying. Select the text and copy it by hand.");
    }
  }
  return (
    <>
      <button type="button" className="btn" onClick={copy}>Copy as text</button>
      <button type="button" className="btn-quiet" onClick={() => window.print()}>Print</button>
      <span role="status" className="text-sm text-muted">{message}</span>
    </>
  );
}
