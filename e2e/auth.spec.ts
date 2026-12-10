import { expect, test } from "@playwright/test";
import { routes } from "../src/lib/routes";

for (const path of routes.filter((p) => p !== "/login")) {
  test(`${path} sends a signed-out visitor to /login`, async ({ page }) => {
    await page.goto(path);
    await expect(page).toHaveURL(/\/login$/);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  });
}

test("login page shows the email form", async ({ page }) => {
  await page.goto("/login");
  await expect(page.getByLabel("Email")).toBeVisible();
  await expect(page.getByRole("button", { name: "Send sign-in link" })).toBeEnabled();
});

test("a non-owner address gets the neutral error", async ({ page }) => {
  await page.goto("/login");
  await page.getByLabel("Email").fill("someone@else.com");
  await page.getByRole("button", { name: "Send sign-in link" }).click();
  await expect(page.getByText("We could not send a link to that address")).toBeVisible();
});

test("an expired link lands on login with a resend form", async ({ page }) => {
  await page.goto("/auth/callback");
  await expect(page).toHaveURL(/\/login\?error=expired$/);
  await expect(page.getByText(/expired or was already used/)).toBeVisible();
  await expect(page.getByRole("button", { name: "Send sign-in link" })).toBeVisible();
});
