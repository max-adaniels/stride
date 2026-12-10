export const RUN_TYPES = [
  "easy",
  "long",
  "recovery",
  "tempo",
  "intervals",
  "race",
  "other",
] as const;
export type RunType = (typeof RUN_TYPES)[number];

export type ActivityFilters = {
  q?: string;
  from?: string;
  to?: string;
  runType?: RunType;
  minKm?: number;
  maxKm?: number;
  source?: "file" | "manual";
  limit: number;
};

export const PAGE_SIZE = 30;
export const MAX_LIMIT = 300;

type Params = Record<string, string | string[] | undefined>;

const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

function validDate(v: string | undefined): string | undefined {
  if (!v || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return undefined;
  const d = new Date(`${v}T00:00:00Z`);
  return Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== v ? undefined : v;
}

function positiveNumber(v: string | undefined): number | undefined {
  if (v == null || v.trim() === "") return undefined;
  const n = Number(v);
  return Number.isFinite(n) && n >= 0 ? n : undefined;
}

/** Reads list filters from URL search params. Never throws; invalid values are dropped. */
export function parseFilters(params: Params): ActivityFilters {
  const out: ActivityFilters = { limit: PAGE_SIZE };

  const rawLimit = Number(first(params.limit));
  if (Number.isFinite(rawLimit) && rawLimit > 0) {
    out.limit = Math.min(MAX_LIMIT, Math.ceil(rawLimit / PAGE_SIZE) * PAGE_SIZE);
  }

  const q = first(params.q)?.trim();
  if (q) out.q = q.slice(0, 100);

  let from = validDate(first(params.from));
  let to = validDate(first(params.to));
  if (from && to && from > to) [from, to] = [to, from];
  if (from) out.from = from;
  if (to) out.to = to;

  const runType = first(params.runType);
  if ((RUN_TYPES as readonly string[]).includes(runType ?? "")) out.runType = runType as RunType;

  let minKm = positiveNumber(first(params.minKm));
  let maxKm = positiveNumber(first(params.maxKm));
  if (minKm != null && maxKm != null && minKm > maxKm) [minKm, maxKm] = [maxKm, minKm];
  if (minKm != null) out.minKm = minKm;
  if (maxKm != null) out.maxKm = maxKm;

  const source = first(params.source);
  if (source === "file" || source === "manual") out.source = source;

  return out;
}

export function hasActiveFilters(f: ActivityFilters): boolean {
  return Boolean(
    f.q || f.from || f.to || f.runType || f.minKm != null || f.maxKm != null || f.source,
  );
}

/** Query string for the current filters (without `limit`), used for links such as Load more. */
export function filtersToParams(f: ActivityFilters): URLSearchParams {
  const p = new URLSearchParams();
  if (f.q) p.set("q", f.q);
  if (f.from) p.set("from", f.from);
  if (f.to) p.set("to", f.to);
  if (f.runType) p.set("runType", f.runType);
  if (f.minKm != null) p.set("minKm", String(f.minKm));
  if (f.maxKm != null) p.set("maxKm", String(f.maxKm));
  if (f.source) p.set("source", f.source);
  return p;
}

/** Escapes a search term for use inside a PostgREST `ilike` pattern within an `or(...)` filter. */
export function escapeLike(text: string): string {
  return text
    .replace(/[,()"]/g, " ")
    .replace(/\\/g, "\\\\")
    .replace(/%/g, "\\%")
    .replace(/_/g, "\\_")
    .trim();
}
