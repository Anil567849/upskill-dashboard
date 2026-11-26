"use client";

import { useState, useTransition } from "react";
import { enrollAction, type EnrollResult } from "@/app/actions";

export function EnrollButton({ studentCode, courseCode }: { studentCode: string; courseCode: string }) {
  const [pending, startTransition] = useTransition();
  const [result, setResult] = useState<EnrollResult | null>(null);

  return (
    <div className="space-y-2">
      <button
        type="button"
        disabled={pending}
        onClick={() =>
          startTransition(async () => {
            setResult(await enrollAction(studentCode, courseCode));
          })
        }
        className="w-full rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-indigo-500 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600 disabled:cursor-wait disabled:opacity-60"
      >
        {pending ? "Enrolling…" : "Enroll"}
      </button>
      <p aria-live="polite" className="min-h-5 text-sm">
        {result?.ok === true && <span className="text-emerald-700">✓ {result.message}</span>}
        {result?.ok === false && <span className="text-red-700">{result.error}</span>}
      </p>
    </div>
  );
}
