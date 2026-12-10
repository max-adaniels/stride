export default function Loading() {
  return (
    <div className="space-y-6" aria-busy="true" aria-label="Loading trends">
      <div className="h-9 w-40 animate-pulse rounded-lg bg-surface-2" />
      <div className="h-48 animate-pulse rounded-xl bg-surface-2" />
      <div className="grid gap-4 lg:grid-cols-2">
        {Array.from({ length: 6 }, (_, i) => (
          <div key={i} className="h-[264px] animate-pulse rounded-xl bg-surface-2" />
        ))}
      </div>
    </div>
  );
}
