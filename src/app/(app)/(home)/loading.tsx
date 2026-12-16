// In its own route group so only the Dashboard uses this skeleton, not every page under (app).
export default function Loading() {
  return (
    <div className="space-y-6" aria-busy="true" aria-label="Loading dashboard">
      <div className="h-9 w-40 skeleton rounded-control" />
      <div className="h-[260px] skeleton rounded-card" />
      <div className="grid gap-6 md:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <div className="h-48 skeleton rounded-card" />
        <div className="h-48 skeleton rounded-card" />
      </div>
      <div className="h-32 skeleton rounded-card" />
    </div>
  );
}
