export function PlaceholderPage({ title, detail }: { title: string; detail?: string }) {
  return (
    <section className="rounded-xl border border-border bg-surface p-4 shadow-[0_1px_2px_rgba(0,0,0,0.06)] md:p-6">
      <h1 className="text-2xl md:text-[28px]">{title}</h1>
      {detail && <p className="mt-1 text-sm text-muted">{detail}</p>}
      <p className="mt-4 text-muted">Coming in a later phase.</p>
    </section>
  );
}
