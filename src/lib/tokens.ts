export type TokenName =
  | "bg"
  | "surface"
  | "surface-2"
  | "border"
  | "ink"
  | "muted"
  | "primary"
  | "primary-hover"
  | "on-primary"
  | "strength"
  | "ok"
  | "watch"
  | "problem";

/** Source of truth: docs/04-design-brief.md section 2. Mirrored in globals.css (guarded by a test). */
export const tokens: Record<"light" | "dark", Record<TokenName, string>> = {
  light: {
    bg: "#F6F4EF",
    surface: "#FFFFFF",
    "surface-2": "#EEEBE3",
    border: "#E3DFD5",
    ink: "#16191D",
    muted: "#5B6470",
    primary: "#0B6E69",
    "primary-hover": "#09564F",
    "on-primary": "#FFFFFF",
    strength: "#2F7D4F",
    ok: "#2A5DA8",
    watch: "#B26A00",
    problem: "#B3261E",
  },
  dark: {
    bg: "#101418",
    surface: "#181D23",
    "surface-2": "#212830",
    border: "#2D353F",
    ink: "#F1F3F5",
    muted: "#A3ACB7",
    primary: "#4FC3BA",
    "primary-hover": "#7AD6CE",
    "on-primary": "#0B1F1E",
    strength: "#6CC48F",
    ok: "#7FA9E6",
    watch: "#E5A650",
    problem: "#F2877F",
  },
};

/** Heart-rate zone colours, docs/04-design-brief.md section 2. Same in light and dark. */
export const zoneColors = {
  1: "#9AA5B1",
  2: "#3C8DBC",
  3: "#3E9B6B",
  4: "#E0A21B",
  5: "#C8442E",
} as const;
