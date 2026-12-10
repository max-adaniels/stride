import { expect, test } from "@playwright/test";

// The shell itself sits behind sign-in, so its layout is covered by src/components/shell/shell.test.tsx.
// These checks only need a page under the root layout, and "/" lands on /login when signed out.
for (const [scheme, rgb] of [
  ["light", "rgb(246, 244, 239)"],
  ["dark", "rgb(16, 20, 24)"],
] as const) {
  test(`${scheme} system preference uses ${scheme} tokens`, async ({ browser }) => {
    const ctx = await browser.newContext({ colorScheme: scheme });
    const page = await ctx.newPage();
    await page.goto("/");
    expect(await page.evaluate(() => getComputedStyle(document.body).backgroundColor)).toBe(rgb);
    await ctx.close();
  });
}
