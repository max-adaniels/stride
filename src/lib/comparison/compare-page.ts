import type { SupabaseClient } from "@supabase/supabase-js";
import { isUuid } from "@/lib/activities/detail";
import type { Database } from "@/lib/supabase/database.types";
import { NORMAL, compareTo, describePaceChange } from "./compare";
import { loadHistory, loadRecentRuns, loadRunSummary, loadSplits, type SplitPace } from "./load";
import { paceOf } from "./match";
import type { MetricRow, RunSummary } from "./types";

const RECENT = 50;
const SUGGESTIONS = 10;
const RUNNING_ROWS: MetricRow["metric"][] = ["runningPace", "runningShare", "runningHr"];

export type ComparePageData = {
  state: "none" | "one" | "both";
  a: RunSummary | null;
  b: RunSummary | null;
  splitsA: SplitPace[];
  splitsB: SplitPace[];
  /** Run A's similar earlier runs, most recent first. */
  suggestions: RunSummary[];
  /** The latest runs of any sport, for the pickers. */
  recent: RunSummary[];
  differentSport: boolean;
  /** Run A against run B. */
  rows: MetricRow[];
  /** One sentence on the pace difference; empty when either pace is missing. */
  summary: string;
  error: "not_found" | "same_run" | null;
};

function summaryOf(a: RunSummary, b: RunSummary): string {
  const pa = paceOf(a);
  const pb = paceOf(b);
  if (pa == null || pb == null) return "";
  const change = describePaceChange(pa, pb);
  return change === NORMAL
    ? "The difference is within normal variation."
    : `Run A was ${change} than run B.`;
}

/**
 * Everything the /compare page shows for the query params a and b. Unknown, deleted or malformed
 * ids and a === b come back as an error message, never as a thrown error.
 */
export async function loadComparePage(
  db: SupabaseClient<Database>,
  userId: string,
  aId: string | undefined,
  bId: string | undefined,
): Promise<ComparePageData> {
  const recent = await loadRecentRuns(db, userId, RECENT);
  const data: ComparePageData = {
    state: "none",
    a: null,
    b: null,
    splitsA: [],
    splitsB: [],
    suggestions: [],
    recent,
    differentSport: false,
    rows: [],
    summary: "",
    error: null,
  };
  if (!aId) return data;
  const a = isUuid(aId) ? await loadRunSummary(db, userId, aId) : null;
  if (!a) return { ...data, error: "not_found" };

  const history = await loadHistory(db, userId, a);
  const one = {
    ...data,
    state: "one" as const,
    a,
    suggestions: history.similar.slice(0, SUGGESTIONS),
  };
  if (!bId) return one;
  if (bId === aId) return { ...one, error: "same_run" };
  const b = isUuid(bId) ? await loadRunSummary(db, userId, bId) : null;
  if (!b) return { ...one, error: "not_found" };

  const [splitsA, splitsB] = await Promise.all([
    loadSplits(db, userId, a.id),
    loadSplits(db, userId, b.id),
  ]);
  const bothRunWalk = a.isRunWalk && b.isRunWalk;
  return {
    ...one,
    state: "both",
    b,
    splitsA,
    splitsB,
    differentSport: a.sport !== b.sport,
    rows: compareTo(a, b).filter((r) => bothRunWalk || !RUNNING_ROWS.includes(r.metric)),
    summary: summaryOf(a, b),
  };
}
