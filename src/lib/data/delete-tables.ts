/**
 * Every table "Delete everything" clears by user_id. Laps, splits, segments, streams and best
 * efforts go by cascade from activities. Order: activities first, profiles last.
 */
export const DELETE_TABLES = [
  "activities",
  "body_measurements",
  "privacy_zones",
  "import_jobs",
  "ai_summaries",
  "findings",
  "profiles",
] as const;
