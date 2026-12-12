import { z } from "@/lib/zod";
import { deriveActivity } from "@/lib/activity/derive";
import { normalisedActivitySchema } from "@/lib/activity/types";
import { defaultActivityName } from "@/lib/activity/names";
import { offsetMinutes } from "@/lib/manual-activity";
import { analyseAndSave } from "@/lib/analysis/server";
import { requireOwner } from "@/lib/auth/require-owner";
import {
  classifyDuplicate,
  duplicateFilter,
  type DuplicateCandidate,
} from "@/lib/import/duplicates";
import { buildImportPayload } from "@/lib/import/to-rows";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import type { Json } from "@/lib/supabase/database.types";

const MAX_BODY_CHARS = 4_000_000;

const bodySchema = z.object({ jobId: z.uuid(), activity: normalisedActivitySchema });

const failed = (reason: string, status: number) =>
  Response.json({ status: "failed", reason }, { status });

/** Import one normalised activity for the signed-in owner. Request bodies and coordinates are never logged. */
export async function POST(req: Request) {
  const owner = await requireOwner();
  if (!owner.ok) return owner.response;
  const userId = owner.userId;

  const text = await req.text();
  if (text.length > MAX_BODY_CHARS) return failed("Activity is too large to import", 413);
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    return failed("Invalid JSON", 400);
  }
  const parsed = bodySchema.safeParse(json);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    return failed(`${issue.path.join(".") || "request"}: ${issue.message}`, 400);
  }
  const { jobId, activity } = parsed.data;
  // The database stores pace in a column that tops out near 100,000 s/km.
  if (activity.distanceM > 0 && activity.movingS / (activity.distanceM / 1000) > 99000) {
    return failed("The distance is too short for the time recorded", 422);
  }

  const admin = createSupabaseAdminClient();
  const job = await admin
    .from("import_jobs")
    .select("id")
    .eq("id", jobId)
    .eq("user_id", userId)
    .maybeSingle();
  if (job.error) return failed("Could not check the import job", 500);
  if (!job.data) return failed("Unknown import job", 400);

  const candidates = await admin
    .from("activities")
    .select("id, file_sha256, garmin_activity_id, started_at, moving_s")
    .eq("user_id", userId)
    .or(duplicateFilter(activity));
  if (candidates.error) return failed("Could not check for duplicates", 500);
  const reason = classifyDuplicate((candidates.data ?? []) as DuplicateCandidate[], activity);
  if (reason) return Response.json({ status: "duplicate", reason });

  const profile = await admin
    .from("profiles")
    .select("max_hr, resting_hr, hr_zone_method, birth_year, hr_zone_bounds, timezone")
    .eq("user_id", userId)
    .maybeSingle();
  const p = profile.data;
  const derived = deriveActivity(activity, {
    maxHr: p?.max_hr ?? null,
    restingHr: p?.resting_hr ?? null,
    zoneMethod: p?.hr_zone_method === "reserve" ? "reserve" : "watch",
    birthYear: p?.birth_year ?? null,
    watchBounds: p?.hr_zone_bounds ?? null,
  });
  const timezone = p?.timezone ?? "Africa/Johannesburg";
  const payload = buildImportPayload(activity, derived, timezone);
  if (activity.source !== "fit") {
    // GPX and TCX carry no local offset, so work it out from the profile time zone.
    const offset = offsetMinutes(Date.parse(activity.startedAt), timezone);
    payload.activity.utc_offset_min = offset;
    if (/^(Morning|Afternoon|Evening|Night) run$/.test(activity.name)) {
      payload.activity.name = defaultActivityName(activity.startedAt, offset);
    }
  }

  const result = await admin.rpc("import_activity", {
    p_user: userId,
    p_activity: payload.activity as unknown as Json,
    p_laps: payload.laps as unknown as Json,
    p_segments: payload.segments as unknown as Json,
    p_splits: payload.splits as unknown as Json,
    p_stream: payload.stream as unknown as Json,
    p_best: payload.best as unknown as Json,
    p_job: jobId,
  });
  if (result.error) return failed("Could not save the activity", 500);
  if (!result.data) return Response.json({ status: "duplicate", reason: "already imported" });
  // A failed analysis never fails the import; the run can be checked again later.
  await analyseAndSave(admin, userId, result.data);
  // Earlier runs' comparisons do not know about this one, so the page suggests a re-check.
  const later = await admin
    .from("activities")
    .select("id")
    .eq("user_id", userId)
    .gt("started_at", activity.startedAt)
    .limit(1);
  const olderThanExisting = !later.error && (later.data?.length ?? 0) > 0;
  return Response.json({ status: "imported", activityId: result.data, olderThanExisting });
}
