const Bar = ({ className = "" }: { className?: string }) => (
  <div className={`animate-pulse rounded-md bg-slate-200 ${className}`} />
);

export function PickerSkeleton() {
  return (
    <div className="flex gap-2" aria-hidden>
      {[0, 1, 2].map((i) => (
        <Bar key={i} className="h-16 w-44 rounded-xl" />
      ))}
    </div>
  );
}

export function DashboardSkeleton() {
  return (
    <div className="space-y-4" aria-busy="true" aria-label="Loading student">
      <Bar className="h-28 w-full rounded-xl" />
      <div className="grid gap-4 lg:grid-cols-3">
        <div className="space-y-3 lg:col-span-2">
          <Bar className="h-20 w-full rounded-xl" />
          <Bar className="h-20 w-full rounded-xl" />
          <Bar className="h-20 w-full rounded-xl" />
        </div>
        <Bar className="h-48 w-full rounded-xl" />
      </div>
    </div>
  );
}
