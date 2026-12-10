import { expect, test } from "@playwright/test";

// The suite has no test sign-in, so these check the signed-out behaviour of the new pages.
test("signed-out visitors are sent to the login page", async ({ page }) => {
  for (const path of [
    "/activities",
    "/activities/11111111-1111-4111-8111-111111111111",
    "/activities/11111111-1111-4111-8111-111111111111/edit",
    "/activities?runType=easy&limit=60",
    "/",
    "/trends",
    "/trends?range=all",
    "/body",
    "/body?range=all",
  ]) {
    await page.goto(path);
    await expect(page, path).toHaveURL(/\/login/);
  }
});

test("the login page has no horizontal scroll", async ({ page }) => {
  await page.goto("/login");
  const width = page.viewportSize()!.width;
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
    width,
  );
});
