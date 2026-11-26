export function ReadTag({ readAt }: { readAt: Date | null }) {
  return readAt ? (
    <span className="text-xs text-slate-400">Read</span>
  ) : (
    <span className="rounded-full bg-indigo-50 px-2 py-0.5 text-xs font-medium text-indigo-700">Unread</span>
  );
}

export const formatWhen = (d: Date) =>
  new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", dateStyle: "medium", timeStyle: "short" }).format(d);
