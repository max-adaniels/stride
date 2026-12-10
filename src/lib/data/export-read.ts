import type { SupabaseClient } from "@supabase/supabase-js";
import { localDate } from "@/lib/trends/weeks";
import { allRows, type Page } from "@/lib/trends/load";
import {
  activitiesCsv,
  bodyCsv,
  readme,
  type ExportActivity,
  type ExportBody,
} from "./export-files";

/** Every table the owner has rows in, exported as data/<table>.json. Streams go one file per run. */
export const EXPORT_TABLES = [
  "profiles",
  "activities",
  "activity_laps",
  "activity_splits",
  "activity_segments",
  "best_efforts",
  "findings",
  "ai_summaries",
  "import_jobs",
  "body_measurements",
  "privacy_zones",
] as const;

type Table = (typeof EXPORT_TABLES)[number];

/** A stable, unique order per table, so paging never skips or repeats a row. */
const ORDER: Record<Table, string[]> = {
  profiles: ["user_id"],
  activities: ["started_at", "id"],
  activity_laps: ["activity_id", "lap_index"],
  activity_splits: ["activity_id", "split_index"],
  activity_segments: ["activity_id", "segment_index"],
  best_efforts: ["id"],
  findings: ["id"],
  ai_summaries: ["id"],
  import_jobs: ["id"],
  body_measurements: ["measured_on", "id"],
  privacy_zones: ["id"],
};

type Row = Record<string, unknown>;
type Db = SupabaseClient;

function readTable(db: Db, table: Table, userId: string): Promise<Row[]> {
  return allRows<Row>((from, to) => {
    let q = db.from(table).select("*").eq("user_id", userId);
    for (const col of ORDER[table]) q = q.order(col, { ascending: true });
    return q.range(from, to) as unknown as PromiseLike<Page<Row>>;
  });
}

/**
 * Reads everything the owner has, with their own session (row-level security applies), and
 * returns the files for the export zip. Any read error throws; an original that cannot be
 * downloaded is left out and listed in README.txt instead.
 */
export async function collectExport(
  db: Db,
  userId: string,
  today: string,
  onProgress: (text: string) => void,
): Promise<{ files: Record<string, Uint8Array | string>; missing: number }> {
  onProgress("Reading your data…");
  const files: Record<string, Uint8Array | string> = {};
  const data = {} as Record<Table, Row[]>;
  for (const table of EXPORT_TABLES) {
    data[table] = await readTable(db, table, userId);
    files[`data/${table}.json`] = JSON.stringify(data[table], null, 2);
  }

  const runs = data.activities as unknown as ExportActivity[];
  for (const run of runs) {
    const { data: stream, error } = await db
      .from("activity_streams")
      .select("*")
      .eq("activity_id", run.id)
      .eq("user_id", userId)
      .maybeSingle();
    if (error) throw new Error(error.message);
    if (stream) files[`data/streams/${run.id}.json`] = JSON.stringify(stream);
  }

  const timeZone = (data.profiles[0]?.timezone as string | undefined) ?? "UTC";
  const withFile = runs.filter((r) => r.file_sha256);
  const missing: { name: string; date: string }[] = [];
  const bucket = db.storage.from("fit-originals");
  for (const [i, run] of withFile.entries()) {
    const name = `${run.file_sha256}.${run.source}`;
    const { data: blob, error } = await bucket.download(`${userId}/${name}`);
    if (error || !blob) missing.push({ name: run.name, date: localDate(run.started_at, timeZone) });
    else files[`originals/${name}`] = new Uint8Array(await blob.arrayBuffer());
    onProgress(`Adding original files: ${i + 1} of ${withFile.length}`);
  }

  files["activities.csv"] = activitiesCsv(runs, timeZone);
  files["body.csv"] = bodyCsv(data.body_measurements as unknown as ExportBody[]);
  files["README.txt"] = readme({ exportedOn: today, missing });
  return { files, missing: missing.length };
}
