export default function Loading() {
  return (
    <div className="space-y-6" aria-busy="true" aria-label="Loading body log">
      <div className="h-9 w-32 animate-pulse rounded-lg bg-surface-2" />
      <div className="h-64 animate-pulse rounded-xl bg-surface-2" />
      <div className="h-80 animate-pulse rounded-xl bg-surface-2" />
    </div>
  );
}
