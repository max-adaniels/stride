import { expect, test, type Page } from "@playwright/test";

// Signed-out pages only. The dashboard, page changes inside the app and the theme quick switch sit
// behind sign-in, so those checks live in journeys/journeys.spec.ts ("motion: ..." tests).

// React's page-change transition leaves two zero-length, already finished animations on the
// ::view-transition pseudo-elements even with reduced motion; nothing moves, so only animations
// that are still to play count.
const running = (page: Page) =>
  page.evaluate(() => document.getAnimations().filter((a) => a.playState !== "finished").length);

test.describe("with reduced motion", () => {
  test.use({ reducedMotion: "reduce" });

  test("sign-in pages run no animations, before or after a page change", async ({ page }) => {
    await page.goto("/login");
    await expect(page.getByRole("heading", { level: 1, name: "Sign in" })).toBeVisible();
    await expect.poll(() => running(page)).toBe(0);
    await page.getByRole("link", { name: "Create an account" }).click();
    await expect(page.getByRole("heading", { level: 1, name: "Create an account" })).toBeVisible();
    await expect.poll(() => running(page)).toBe(0);
  });

  test("a saved theme is applied at once and survives a reload", async ({ page }) => {
    await page.goto("/login");
    await page.evaluate(() => localStorage.setItem("theme", "race"));
    await page.reload();
    await expect(page.locator("html")).toHaveAttribute("data-theme", "race");
    await expect.poll(() => running(page)).toBe(0);
  });
});

test("without reduced motion the sign-in backdrop moves", async ({ page }) => {
  // Shows the check above is not empty by accident: the same page does animate normally.
  await page.goto("/login");
  await expect(page.getByRole("heading", { level: 1, name: "Sign in" })).toBeVisible();
  expect(await running(page)).toBeGreaterThan(0);
});
