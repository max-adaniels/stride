export default function Loading() {
  return (
    <div className="space-y-6" aria-busy="true" aria-label="Loading body log">
      <div className="h-9 w-32 skeleton rounded-control" />
      <div className="h-64 skeleton rounded-card" />
      <div className="h-80 skeleton rounded-card" />
    </div>
  );
}
