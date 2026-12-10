/**
 * Seeds fake activities for a performance check, or removes them again.
 * Usage:
 *   npx tsx --env-file=.env.local scripts/seed-activities.ts --user <user-uuid> [--count 1000]
 *   npx tsx --env-file=.env.local scripts/seed-activities.ts --user <user-uuid> --clear
 * Needs NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY. Point it at a local or preview
 * project, not production. Seeded rows are named "SEED ..." so --clear removes only those.
 * The script prints the project it will write to and refuses to run unless you pass
 * --confirm <that project's host name>, so a wrong .env.local cannot seed the live database.
 */
import { createClient } from "@supabase/supabase-js";

const args = process.argv.slice(2);
const flag = (name: string) => {
  const i = args.indexOf(name);
  return i === -1 ? undefined : (args[i + 1] ?? "");
};
const user = flag("--user");
if (!user) {
  console.error(
    "Usage: npx tsx --env-file=.env.local scripts/seed-activities.ts --user <uuid> --confirm <host> [--count N | --clear]",
  );
  process.exit(1);
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
if (!UUID.test(user)) {
  console.error("--user must be a user id (uuid)");
  process.exit(1);
}
const count = Number(flag("--count") ?? 1000);
if (!Number.isInteger(count) || count < 1 || count > 5000) {
  console.error("--count must be a whole number from 1 to 5000");
  process.exit(1);
}

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !key) {
  console.error("NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must be set");
  process.exit(1);
}
const host = new URL(url).host;
if (flag("--confirm") !== host) {
  console.error(
    `This would write to ${host}. Re-run with --confirm ${host} if that is the right project.`,
  );
  process.exit(1);
}
const supabase = createClient(url, key, { auth: { persistSession: false } });

async function main() {
  if (args.includes("--clear")) {
    const { error, count } = await supabase
      .from("activities")
      .delete({ count: "exact" })
      .eq("user_id", user!)
      .like("name", "SEED %");
    if (error) throw error;
    console.log(`Removed ${count} seeded activities`);
    return;
  }

  const types = ["easy", "long", "recovery", "tempo", "intervals", "race", "other"] as const;
  const rows = Array.from({ length: count }, (_, i) => {
    const distanceM = Math.round((3 + ((i * 7) % 18) + (i % 10) / 10) * 1000);
    const pace = 300 + ((i * 13) % 120);
    const route = {
      type: "LineString",
      coordinates: Array.from({ length: 40 }, (_, k) => {
        const a = (k / 39) * Math.PI * 2;
        return [28 + Math.cos(a) * 0.01, -26 + Math.sin(a) * 0.007];
      }),
    };
    return {
      user_id: user!,
      source: "fit" as const,
      name: `SEED run ${i + 1}`,
      run_type: types[i % types.length],
      started_at: new Date(Date.UTC(2023, 0, 1) + i * 86_400_000).toISOString(),
      utc_offset_min: 120,
      elapsed_s: Math.round((distanceM / 1000) * pace),
      moving_s: Math.round((distanceM / 1000) * pace),
      distance_m: distanceM,
      avg_hr: 140 + (i % 30),
      has_gps: true,
      route_geojson: route,
    };
  });

  for (let i = 0; i < rows.length; i += 200) {
    const { error } = await supabase.from("activities").insert(rows.slice(i, i + 200));
    if (error) throw error;
  }
  console.log(`Seeded ${rows.length} activities`);
}

main().catch((e) => {
  console.error(e.message ?? e);
  process.exit(1);
});
