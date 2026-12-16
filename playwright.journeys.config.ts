import { execSync } from "node:child_process";
import { defineConfig, devices } from "@playwright/test";

/**
 * Signed-in journeys (J1 to J8, plus a restore) against the LOCAL Supabase started with
 * `npx supabase start`. Never point this at the live project: it deletes the test account.
 */
function localSupabase(): Record<string, string> {
  // CI has the pinned CLI on PATH (supabase/setup-cli); locally it runs through npx.
  const cli = process.env.CI ? "supabase" : "npx supabase";
  const out = execSync(`${cli} status -o env`, { encoding: "utf8" });
  const env: Record<string, string> = {};
  for (const line of out.split(/\r?\n/)) {
    const m = /^([A-Z_]+)="?(.*?)"?$/.exec(line.trim());
    if (m) env[m[1]] = m[2];
  }
  const url = env.API_URL ?? "";
  if (!/^http:\/\/(127\.0\.0\.1|localhost):/.test(url)) {
    throw new Error(`Journeys only run against a local Supabase, got "${url}"`);
  }
  return env;
}

const sb = localSupabase();
const EMAIL = "runner@example.test";
// A test value for the local database only, not a secret.
const PASSWORD = "journey-password-1";

process.env.JOURNEY_EMAIL = EMAIL;
process.env.JOURNEY_PASSWORD = PASSWORD;
process.env.JOURNEY_SUPABASE_URL = sb.API_URL;
process.env.JOURNEY_SERVICE_ROLE_KEY = sb.SERVICE_ROLE_KEY;
process.env.JOURNEY_MAIL_URL = sb.MAILPIT_URL ?? sb.INBUCKET_URL ?? "http://127.0.0.1:54324";

export default defineConfig({
  testDir: "./journeys",
  reporter: "list",
  workers: 1,
  timeout: 90_000,
  use: {
    ...devices["Desktop Chrome"],
    baseURL: "http://localhost:3000",
    viewport: { width: 1280, height: 900 },
  },
  webServer: {
    command: "npm run build && npm run start",
    url: "http://localhost:3000/login",
    reuseExistingServer: !process.env.CI,
    timeout: 300_000,
    env: {
      NEXT_PUBLIC_SUPABASE_URL: sb.API_URL,
      NEXT_PUBLIC_SUPABASE_ANON_KEY: sb.ANON_KEY,
      SUPABASE_SERVICE_ROLE_KEY: sb.SERVICE_ROLE_KEY,
    },
  },
});
