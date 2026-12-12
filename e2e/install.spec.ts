import { expect, test } from "@playwright/test";

// A phone fetches these signed out (the manifest without cookies), so none may bounce to /login.
test("the manifest is public and names Stride", async ({ request }) => {
  const res = await request.get("/manifest.webmanifest", { maxRedirects: 0 });
  expect(res.status()).toBe(200);
  const m = await res.json();
  expect(m).toMatchObject({ name: "Stride", display: "standalone", start_url: "/" });
});

test("the service worker is public JavaScript", async ({ request }) => {
  const res = await request.get("/sw.js", { maxRedirects: 0 });
  expect(res.status()).toBe(200);
  expect(res.headers()["content-type"]).toContain("javascript");
  expect(await res.text()).toContain("stride-pages-v1");
});

for (const path of ["/icons/192.png", "/icons/512.png", "/icons/maskable-512.png"]) {
  test(`${path} is a public PNG`, async ({ request }) => {
    const res = await request.get(path, { maxRedirects: 0 });
    expect(res.status()).toBe(200);
    expect(res.headers()["content-type"]).toBe("image/png");
  });
}

test("pages link the manifest, the icons and the theme colour", async ({ page }) => {
  await page.goto("/login");
  await expect(page.locator('link[rel="manifest"]')).toHaveAttribute(
    "href",
    "/manifest.webmanifest",
  );
  await expect(page.locator('link[rel="apple-touch-icon"]')).toHaveCount(1);
  await expect(page.locator('link[rel="icon"]').first()).toHaveAttribute("href", /\/icon/);
  await expect(page.locator('meta[name="theme-color"]')).toHaveCount(2);
});

test("the tab and iPhone icons are public", async ({ page, request }) => {
  await page.goto("/login");
  for (const rel of ["icon", "apple-touch-icon"]) {
    const href = await page.locator(`link[rel="${rel}"]`).first().getAttribute("href");
    const res = await request.get(href!, { maxRedirects: 0 });
    expect(res.status(), rel).toBe(200);
    expect(res.headers()["content-type"]).toBe("image/png");
  }
});

test("the service worker takes over and answers when the network is gone", async ({
  page,
  context,
}) => {
  await page.goto("/login");
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => undefined));
  await page.reload();
  expect(await page.evaluate(() => navigator.serviceWorker.controller != null)).toBe(true);
  await context.setOffline(true);
  await page.goto("/trends");
  await expect(page.getByText("You're offline and this page hasn't been saved yet.")).toBeVisible();
  await expect(page.getByRole("link", { name: "Open the Dashboard" })).toHaveAttribute("href", "/");
  await context.setOffline(false);
});
