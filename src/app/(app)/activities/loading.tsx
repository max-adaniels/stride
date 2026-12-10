export default function Loading() {
  return (
    <div className="space-y-3" aria-busy="true" aria-label="Loading activities">
      <div className="h-9 w-40 animate-pulse rounded-lg bg-surface-2" />
      {Array.from({ length: 5 }, (_, i) => (
        <div key={i} className="h-[104px] animate-pulse rounded-xl bg-surface-2" />
      ))}
    </div>
  );
}
