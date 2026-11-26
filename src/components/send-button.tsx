"use client";

import { useState, useTransition } from "react";
import { sendNotificationsAction, type SendResult } from "@/app/actions";
import type { NotificationKind } from "@/lib/notifications";

export function SendButton({ kind, count }: { kind: NotificationKind; count: number }) {
  const [pending, startTransition] = useTransition();
  const [result, setResult] = useState<SendResult | null>(null);

  return (
    <div className="space-y-2">
      <button
        type="button"
        disabled={pending || count === 0}
        onClick={() => startTransition(async () => setResult(await sendNotificationsAction(kind)))}
        className="w-full rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-indigo-500 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600 disabled:cursor-not-allowed disabled:bg-slate-300"
      >
        {pending ? "Sending…" : count === 0 ? "Nobody to send to" : `Send to ${count} ${count === 1 ? "learner" : "learners"}`}
      </button>
      <p aria-live="polite" className="min-h-5 text-sm">
        {result?.ok === true &&
          (result.sent > 0 ? (
            <span className="text-emerald-700">✓ Sent {result.sent}. See history below.</span>
          ) : (
            <span className="text-slate-500">Nothing new to send.</span>
          ))}
        {result?.ok === false && <span className="text-red-700">{result.error}</span>}
      </p>
    </div>
  );
}
