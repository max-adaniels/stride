export default function Loading() {
  return (
    <div className="space-y-6" aria-busy="true" aria-label="Loading trends">
      <div className="h-9 w-40 skeleton rounded-control" />
      <div className="h-48 skeleton rounded-card" />
      <div className="grid gap-4 lg:grid-cols-2">
        {Array.from({ length: 6 }, (_, i) => (
          <div key={i} className="h-[264px] skeleton rounded-card" />
        ))}
      </div>
    </div>
  );
}
