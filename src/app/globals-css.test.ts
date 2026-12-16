import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const css = readFileSync(join(process.cwd(), "src/app/globals.css"), "utf8");

/** Top-level rule blocks (no nesting) as their selector list and declarations, in source order. */
const blocks = [...css.matchAll(/(?:^|\n)([^@{}\s/][^{}]*?)\{([^{}]*)\}/g)].map((m) => ({
  selectors: m[1].split(",").map((s) => s.trim()),
  body: m[2],
}));

/** The custom properties an element with `selector` gets, merging every block that lists it. */
function tokens(selector: string): Record<string, string> {
  const generic = selector.startsWith("[data-theme") ? "[data-theme]" : null;
  const out: Record<string, string> = {};
  const matching = blocks.filter(
    (b) => b.selectors.includes(selector) || (generic && b.selectors.includes(generic)),
  );
  if (!matching.some((b) => b.selectors.includes(selector))) {
    throw new Error(`no block for ${selector}`);
  }
  for (const b of matching) {
    for (const d of b.body.matchAll(/(--[\w-]+)\s*:\s*([^;]+);/g)) {
      out[d[1]] = d[2].replace(/\s+/g, " ").trim();
    }
  }
  return out;
}

function luminance(hex: string): number {
  const h = hex.replace("#", "");
  const [r, g, b] = [0, 2, 4].map((i) => {
    const c = parseInt(h.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(a: string, b: string): number {
  const [x, y] = [luminance(a), luminance(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
}

const THEMES = [
  ":root",
  '[data-theme="light"]',
  '[data-theme="dark"]',
  '[data-theme="track"]',
  '[data-theme="night"]',
  '[data-theme="race"]',
  '[data-theme="trail"]',
];

describe("globals.css themes", () => {
  for (const sel of THEMES) {
    describe(sel, () => {
      const t = tokens(sel);

      it("text and finding colours reach 4.5:1 on every background", () => {
        for (const fg of ["--ink", "--muted", "--strength", "--ok", "--watch", "--problem"]) {
          for (const bg of ["--bg", "--surface", "--surface-2"]) {
            expect(contrast(t[fg], t[bg]), `${fg} on ${bg}`).toBeGreaterThanOrEqual(4.5);
          }
        }
      });

      it("primary reaches 3:1 on the page and cards, and its text 4.5:1", () => {
        expect(contrast(t["--primary"], t["--bg"])).toBeGreaterThanOrEqual(3);
        expect(contrast(t["--primary"], t["--surface"])).toBeGreaterThanOrEqual(3);
        expect(contrast(t["--on-primary"], t["--primary"])).toBeGreaterThanOrEqual(4.5);
      });

      it("defines its shapes", () => {
        for (const k of ["--r-card", "--r-control", "--card-border", "--card-shadow"]) {
          expect(t[k], k).toBeTruthy();
        }
      });
    });
  }

  it("gives each theme the heading and big-number weights from the spec", () => {
    const weights = (sel: string) => {
      const t = tokens(sel);
      return [t["--heading-weight"], t["--display-weight"]];
    };
    expect(weights('[data-theme="light"]')).toEqual(["700", "800"]);
    expect(weights('[data-theme="track"]')).toEqual(["800", "800"]);
    expect(weights('[data-theme="night"]')).toEqual(["800", "800"]);
    expect(weights('[data-theme="race"]')).toEqual(["900", "900"]);
    expect(weights('[data-theme="trail"]')).toEqual(["700", "700"]);
  });

  it("draws theme-card focus and selection rings in the page's colours, not the card's own", () => {
    // The ring sits on the page background, so a card's own ink or primary can vanish against it.
    const group = blocks.find((b) => b.selectors.includes(".theme-cards"));
    expect(group?.body).toMatch(/--page-ink:\s*var\(--ink\)/);
    expect(group?.body).toMatch(/--page-primary:\s*var\(--primary\)/);
    const checked = blocks.find((b) => b.selectors.some((s) => s.includes(":checked)")));
    const focus = blocks.find((b) => b.selectors.some((s) => s.includes(":focus-visible)")));
    expect(checked?.body).toMatch(/var\(--page-primary\)/);
    expect(focus?.body).toMatch(/var\(--page-ink\)/);
  });

  it("turns every view transition off under reduced motion", () => {
    const blocks = [
      ...css.matchAll(/@media \(prefers-reduced-motion: reduce\)\s*\{([\s\S]*?)\n\}/g),
    ];
    const vt = blocks.find((b) => b[1].includes("::view-transition-group(*)"));
    expect(vt?.[1]).toMatch(/animation:\s*none/);
    const reducedMotion = css.slice(css.lastIndexOf("@media (prefers-reduced-motion: reduce)"));
    expect(reducedMotion).toMatch(/\.stagger > \* \{[^}]*opacity:\s*1 !important/);
    expect(reducedMotion).toMatch(/\.stagger > \* \{[^}]*translate:\s*none !important/);
  });

  it("defines the motion tokens", () => {
    const root = tokens(":root");
    expect(root["--ease-out"]).toBe("cubic-bezier(0.16, 1, 0.3, 1)");
    expect(root["--dur-fast"]).toBe("120ms");
    expect(root["--dur-base"]).toBe("220ms");
    expect(root["--dur-slow"]).toBe("450ms");
    expect(root["--ease-spring"]).toMatch(/^linear\(/);
  });
});
