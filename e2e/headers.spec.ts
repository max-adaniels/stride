import { expect, test } from "@playwright/test";

const POLICY = "content-security-policy-report-only";

test("the sign-in page carries every security header", async ({ request }) => {
  const res = await request.get("/login");
  const h = res.headers();
  expect(h["x-content-type-options"]).toBe("nosniff");
  expect(h["referrer-policy"]).toBe("same-origin");
  expect(h["x-frame-options"]).toBe("DENY");
  expect(h["permissions-policy"]).toBe("camera=(), microphone=(), geolocation=(), payment=()");
  expect(h["cross-origin-opener-policy"]).toBe("same-origin");
  expect(h[POLICY]).toContain("'strict-dynamic'");
  expect(h[POLICY]).toContain("frame-ancestors 'none'");
});

test("signed-out redirects carry the policy too", async ({ request }) => {
  const res = await request.get("/", { maxRedirects: 0 });
  expect(res.status()).toBe(307);
  expect(res.headers()[POLICY]).toContain("'nonce-");
});

for (const scheme of ["light", "dark"] as const) {
  test(`the sign-in page breaks no policy rule (${scheme})`, async ({ browser }) => {
    const ctx = await browser.newContext({ colorScheme: scheme });
    const page = await ctx.newPage();
    const violations: string[] = [];
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("console", (m) => {
      if (m.type() === "error") errors.push(m.text());
      if (/Content Security Policy|Content-Security-Policy/i.test(m.text()))
        violations.push(m.text());
    });
    const res = await page.goto("/login");
    const nonce = /'nonce-([^']+)'/.exec(res!.headers()[POLICY] ?? "")?.[1];
    expect(nonce).toBeTruthy();
    // Every script Next.js wrote into the page carries this response's nonce.
    const scripts = await page.$$eval("script", (els) => els.map((e) => e.nonce));
    expect(scripts.length).toBeGreaterThan(0);
    expect(scripts.every((n) => n === nonce)).toBe(true);
    await page.getByRole("textbox").first().waitFor();
    expect(violations).toEqual([]);
    expect(errors).toEqual([]);
    await ctx.close();
  });
}
