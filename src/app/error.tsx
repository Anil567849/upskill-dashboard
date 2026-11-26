"use client";

export default function Error({ retry }: { error: unknown; retry: () => void }) {
  return (
    <main className="mx-auto w-full max-w-5xl px-4 py-10">
      <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-5 text-red-800">
        <p className="font-semibold">Something went wrong.</p>
        <button
          type="button"
          onClick={() => retry()}
          className="mt-3 rounded-lg bg-white px-3 py-1.5 text-sm font-medium ring-1 ring-red-200 hover:bg-red-100"
        >
          Try again
        </button>
      </div>
    </main>
  );
}
