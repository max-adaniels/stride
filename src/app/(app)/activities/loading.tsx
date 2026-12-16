export default function Loading() {
  return (
    <div className="space-y-3" aria-busy="true" aria-label="Loading activities">
      <div className="h-9 w-40 skeleton rounded-control" />
      {Array.from({ length: 5 }, (_, i) => (
        <div key={i} className="h-[104px] skeleton rounded-card" />
      ))}
    </div>
  );
}
