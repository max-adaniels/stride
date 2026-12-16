export function PlaceholderPage({ title, detail }: { title: string; detail?: string }) {
  return (
    <section className="card p-4 md:p-6">
      <h1 className="text-2xl md:text-[28px]">{title}</h1>
      {detail && <p className="mt-1 text-sm text-muted">{detail}</p>}
      <p className="mt-4 text-muted">Coming in a later phase.</p>
    </section>
  );
}
