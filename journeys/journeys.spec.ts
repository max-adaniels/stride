import { readFileSync } from "node:fs";
import { expect, test, type BrowserContext, type Page } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";
import { unzipSync } from "fflate";
import { buildFitFile } from "../tests/fixtures/build-fit";

// The journeys from docs/03-app-flow.md, in order, as one owner on a local database.
// J2 (watch folder over USB) needs a real folder picker, so it is covered by importing the
// same kind of file through "Choose files" (J3's path).

const OWNER = process.env.JOURNEY_OWNER!;
const SUPABASE_URL = process.env.JOURNEY_SUPABASE_URL!;
const SERVICE_KEY = process.env.JOURNEY_SERVICE_ROLE_KEY!;
const MAIL = process.env.JOURNEY_MAIL_URL!;

const FIT_NAME = "12345678901_ACTIVITY.fit";
const fit = Buffer.from(buildFitFile({ startTime: new Date(Date.now() - 26 * 3600 * 1000) }));

test.describe.configure({ mode: "serial" });

let context: BrowserContext;
let page: Page;

/** Starts from nothing: no owner account (its rows cascade away) and an empty mailbox. */
async function resetOwner() {
  const admin = createClient(SUPABASE_URL, SERVICE_KEY, { auth: { persistSession: false } });
  const { data, error } = await admin.auth.admin.listUsers();
  if (error) throw error;
  for (const u of data.users.filter((u) => u.email === OWNER)) {
    const { error: e } = await admin.auth.admin.deleteUser(u.id);
    if (e) throw e;
  }
  await fetch(`${MAIL}/api/v1/messages`, { method: "DELETE" });
}

/** The newest magic link sent to the owner. */
async function latestSignInLink(): Promise<string> {
  for (let i = 0; i < 30; i++) {
    const list = (await (await fetch(`${MAIL}/api/v1/messages`)).json()) as {
      messages: { ID: string; To: { Address: string }[] }[];
    };
    const msg = list.messages.find((m) => m.To.some((t) => t.Address === OWNER));
    if (msg) {
      const full = (await (await fetch(`${MAIL}/api/v1/message/${msg.ID}`)).json()) as {
        Text: string;
      };
      const link = /(http\S+\/auth\/v1\/verify\S+)/.exec(full.Text)?.[1];
      if (link) return link.replace(/&amp;/g, "&");
    }
    await new Promise((r) => setTimeout(r, 500));
  }
  throw new Error("No sign-in email arrived");
}

/** Signs in the way the owner does: ask for a link, open it from the mailbox. */
async function signIn() {
  await fetch(`${MAIL}/api/v1/messages`, { method: "DELETE" });
  await page.goto("/login");
  await page.getByLabel("Email").fill(OWNER);
  await page.getByRole("button", { name: "Send sign-in link" }).click();
  await expect(page.getByRole("heading", { name: "Check your email" })).toBeVisible();
  await page.goto(await latestSignInLink());
  await expect(page).toHaveURL("http://localhost:3000/");
}

async function importFit(buffer: Buffer, name = FIT_NAME) {
  await page.goto("/import");
  await page.locator('input[type="file"]').setInputFiles({
    name,
    mimeType: "application/octet-stream",
    buffer,
  });
  await expect(page.getByText(/1 imported · 0 already imported · 0 failed/)).toBeVisible({
    timeout: 60_000,
  });
}

/** The runs listed on the Activities page, by id (a row may link to its run more than once). */
async function listedRuns(): Promise<string[]> {
  await page.goto("/activities");
  await page.locator("main h1").waitFor();
  const hrefs = await page
    .locator("main a[href]")
    .evaluateAll((as) => as.map((a) => a.getAttribute("href") ?? ""));
  return [...new Set(hrefs.filter((h) => /^\/activities\/[0-9a-f-]{36}$/.test(h)))];
}

test.beforeAll(async ({ browser }) => {
  await resetOwner();
  context = await browser.newContext();
  page = await context.newPage();
});

test.afterAll(async () => {
  await context?.close();
});

test("J1 first-time setup: sign in with an emailed link and set up my details", async () => {
  await page.goto("/");
  await expect(page).toHaveURL(/\/login$/);
  await signIn();
  // A new owner with no runs sees the welcome empty state.
  await expect(page.getByRole("heading", { name: "Welcome to Stride" })).toBeVisible();

  await page.goto("/settings");
  await page.getByLabel("Maximum heart rate").fill("200");
  await page.getByLabel("Resting heart rate").first().fill("60");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByRole("status").filter({ hasText: /^Saved$/ })).toBeVisible();
});

test("J2/J3 import a watch file", async () => {
  await importFit(fit);
  expect(await listedRuns()).toHaveLength(1);
});

test("J5 review a run: verdict, findings, map and charts", async () => {
  const [run] = await listedRuns();
  await page.goto(run);
  await expect(page.getByRole("heading", { name: "Coaching" })).toBeVisible();
  await expect(page.getByRole("region", { name: /^Route map/ })).toBeVisible();
  await expect(page.locator("canvas.maplibregl-canvas")).toHaveCount(1);
  await expect(page.locator("svg.recharts-surface").first()).toBeVisible();
});

test("J4 log a run without a file", async () => {
  await page.goto("/activities/new");
  await page.getByLabel("Start time").fill("07:00");
  await page.getByLabel("Distance (km)").fill("5");
  await page.getByLabel("Time taken (h:mm:ss)").fill("0:35:00");
  await page.getByRole("button", { name: "Save run" }).click();
  await expect(page).toHaveURL(/\/activities\/[0-9a-f-]{36}$/);
  expect(await listedRuns()).toHaveLength(2);
});

test("J6 see if I'm improving: Dashboard and Trends", async () => {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "This week" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Last run" })).toBeVisible();
  await page.goto("/trends");
  await expect(page.locator("svg.recharts-surface").first()).toBeVisible();
});

test("J7 hide home on the map", async () => {
  await page.goto("/settings");
  const form = page.getByRole("form", { name: "Add a privacy zone" });
  await form.getByLabel("Latitude").fill("10");
  await form.getByLabel("Longitude").fill("10.01");
  await form.getByLabel("Radius (m)").fill("300");
  await form.getByRole("button", { name: "Save zone" }).click();
  await expect(page.getByText("Zone saved.")).toBeVisible();

  // The imported run (the one with a route); the manual run has none.
  const runs = await listedRuns();
  await page.goto(runs[runs.length - 1]);
  await expect(page.getByText("Parts inside your privacy zones are hidden.")).toBeVisible();
  await page.getByRole("link", { name: "Show full route" }).click();
  await expect(page.getByText("Showing the full route.")).toBeVisible();
});

test("J8 log my weight", async () => {
  await page.goto("/body");
  await page.getByLabel("Weight (kg)").fill("70.4");
  await page.getByRole("button", { name: "Add measurement" }).click();
  await expect(page.getByRole("table", { name: "Entries" })).toContainText("70.4");
});

test("restore: export, delete everything, import the original files back", async () => {
  await page.goto("/settings");
  const [download] = await Promise.all([
    page.waitForEvent("download", { timeout: 60_000 }),
    page.getByRole("button", { name: "Export my data" }).click(),
  ]);
  const zip = unzipSync(new Uint8Array(readFileSync((await download.path())!)));
  const originals = Object.keys(zip).filter((n) => n.startsWith("originals/") && zip[n].length);
  expect(originals).toHaveLength(1);

  await page.getByRole("button", { name: "Delete everything" }).click();
  await page.getByLabel("Type DELETE to confirm").fill("DELETE");
  await page
    .getByRole("form", { name: "Delete everything" })
    .getByRole("button", { name: "Delete everything" })
    .click();
  // Delete everything keeps the account but signs out.
  await page.waitForURL(/\/login$/, { timeout: 30_000 });
  await signIn();
  expect(await listedRuns()).toHaveLength(0);

  await importFit(Buffer.from(zip[originals[0]]), originals[0].split("/").pop());
  expect(await listedRuns()).toHaveLength(1);
});

test("accessibility: every signed-in page passes axe", async ({ browser }) => {
  // axe is injected as a script, which the security policy rightly refuses; this context only.
  const a11y = await browser.newContext({
    bypassCSP: true,
    storageState: await context.storageState(),
  });
  const p = await a11y.newPage();
  const [run] = await listedRuns();
  const pages = [
    "/",
    "/activities",
    run,
    `${run}/edit`,
    "/activities/new",
    "/import",
    "/trends",
    "/body",
    "/compare",
    "/settings",
    "/no-such-page",
  ];
  const failures: string[] = [];
  for (const path of pages) {
    await p.goto(path);
    await p.locator("main h1").waitFor();
    await p.addScriptTag({ path: "node_modules/axe-core/axe.min.js" });
    const violations = await p.evaluate(async () => {
      const r = await (
        window as unknown as {
          axe: {
            run: (
              c?: unknown,
            ) => Promise<{ violations: { id: string; nodes: { target: string[] }[] }[] }>;
          };
        }
      ).axe.run(document);
      return r.violations.map(
        (v) =>
          `${v.id} (${v.nodes
            .map((n) => n.target.join(" "))
            .slice(0, 3)
            .join(", ")})`,
      );
    });
    failures.push(...violations.map((v) => `${path}: ${v}`));
  }
  await a11y.close();
  expect(failures).toEqual([]);
});
