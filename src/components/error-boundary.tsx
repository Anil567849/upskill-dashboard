"use client";

import { catchError, type ErrorInfo } from "next/error";

function ErrorFallback(props: { title: string }, { retry }: ErrorInfo) {
  return (
    <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-5 text-red-800">
      <p className="font-semibold">{props.title}</p>
      <p className="mt-1 text-sm">This is usually a temporary connection problem.</p>
      <button
        type="button"
        onClick={() => retry()}
        className="mt-3 rounded-lg bg-white px-3 py-1.5 text-sm font-medium ring-1 ring-red-200 hover:bg-red-100"
      >
        Try again
      </button>
    </div>
  );
}

export const ErrorBoundary = catchError(ErrorFallback);
