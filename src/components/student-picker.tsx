"use client";

import Link, { useLinkStatus } from "next/link";
import type { StudentSummary } from "@/lib/queries";
import { StatusBadge } from "./status-badge";

function PendingDot() {
  const { pending } = useLinkStatus();
  return pending ? (
    <span aria-hidden className="absolute right-2 top-2 size-2 animate-pulse rounded-full bg-indigo-500" />
  ) : null;
}

export function StudentPicker({ students, selected }: { students: StudentSummary[]; selected: string }) {
  return (
    <nav aria-label="Students">
      <ul className="-mx-4 flex snap-x gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:flex-wrap sm:overflow-visible sm:px-0">
        {students.map((s) => {
          const active = s.code === selected;
          return (
            <li key={s.code} className="snap-start">
              <Link
                href={`/?student=${encodeURIComponent(s.code)}`}
                scroll={false}
                aria-current={active ? "page" : undefined}
                className={`relative flex min-w-44 flex-col gap-1.5 rounded-xl border px-3 py-2.5 text-left transition ${
                  active
                    ? "border-indigo-500 bg-indigo-50 shadow-sm"
                    : "border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50"
                }`}
              >
                <span className="font-medium text-slate-900">{s.name}</span>
                <span className="flex items-center gap-2">
                  <StatusBadge status={s.status} />
                  {s.atRiskCount > 1 && <span className="text-xs text-red-700">{s.atRiskCount} courses</span>}
                </span>
                <PendingDot />
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
