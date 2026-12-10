// In its own route group so only the Dashboard uses this skeleton, not every page under (app).
export default function Loading() {
  return (
    <div className="space-y-6" aria-busy="true" aria-label="Loading dashboard">
      <div className="h-9 w-40 animate-pulse rounded-lg bg-surface-2" />
      <div className="h-[260px] animate-pulse rounded-xl bg-surface-2" />
      <div className="grid gap-6 md:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <div className="h-48 animate-pulse rounded-xl bg-surface-2" />
        <div className="h-48 animate-pulse rounded-xl bg-surface-2" />
      </div>
      <div className="h-32 animate-pulse rounded-xl bg-surface-2" />
    </div>
  );
}
