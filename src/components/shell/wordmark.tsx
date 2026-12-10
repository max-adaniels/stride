export function Wordmark() {
  return (
    <span className="font-heading text-2xl font-extrabold tracking-tight text-ink">
      <span aria-hidden className="lg:hidden">
        S
      </span>
      <span className="sr-only lg:not-sr-only">Stride</span>
      <span
        aria-hidden
        className="ml-0.5 inline-block size-1.5 rounded-full bg-primary align-baseline"
      />
    </span>
  );
}
