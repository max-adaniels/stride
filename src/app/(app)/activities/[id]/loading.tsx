export default function Loading() {
  return (
    <div className="space-y-6 md:space-y-8" aria-busy="true" aria-label="Loading run">
      <div className="h-9 w-56 skeleton rounded-control" />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {Array.from({ length: 4 }, (_, i) => (
          <div key={i} className="h-24 skeleton rounded-card" />
        ))}
      </div>
      <div className="h-16 skeleton rounded-card" />
      <div className="grid gap-6 md:gap-8 lg:grid-cols-12">
        <div className="h-80 skeleton rounded-card lg:col-span-8" />
        <div className="h-80 skeleton rounded-card lg:col-span-4" />
      </div>
    </div>
  );
}
