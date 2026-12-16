/** The one list of themes. `system`, `light` and `dark` are all the Calm theme. */
export const THEME_IDS = ["system", "light", "dark", "track", "night", "race", "trail"] as const;
export type ThemeId = (typeof THEME_IDS)[number];

export type ThemeInfo = {
  id: "calm" | "track" | "night" | "race" | "trail";
  label: string;
  description: string;
  mode: "auto" | "light" | "dark";
  /** Phone status-bar colour (the theme's background); null keeps the light/dark meta tags. */
  statusBar: string | null;
};

export const PICKER_THEMES: ThemeInfo[] = [
  {
    id: "calm",
    label: "Calm",
    description: "Quiet and clear, light or dark",
    mode: "auto",
    statusBar: null,
  },
  {
    id: "track",
    label: "Track",
    description: "Rubber track, chalk lane lines",
    mode: "dark",
    statusBar: "#2A120D",
  },
  {
    id: "night",
    label: "Night run",
    description: "Midnight and safety orange",
    mode: "dark",
    statusBar: "#0B1426",
  },
  {
    id: "race",
    label: "Race day",
    description: "Paper race bib, timing-chip red",
    mode: "light",
    statusBar: "#F4F4F1",
  },
  {
    id: "trail",
    label: "Trail",
    description: "Moss, granite, wet earth",
    mode: "light",
    statusBar: "#E7E9E1",
  },
];

/** A stored or requested value as a known theme; anything unknown is `system`. */
export function themeFor(id: string | undefined): ThemeId {
  return (THEME_IDS as readonly string[]).includes(id ?? "") ? (id as ThemeId) : "system";
}

/** `resolved` is next-themes' resolvedTheme: `light`, `dark`, `track`, ... */
export function isDarkTheme(resolved: string | undefined): boolean {
  if (resolved === "dark") return true;
  return PICKER_THEMES.some((t) => t.id === resolved && t.mode === "dark");
}

export function statusBarColour(resolved: string | undefined): string | null {
  return PICKER_THEMES.find((t) => t.id === resolved)?.statusBar ?? null;
}

/** The `data-theme` value a stored theme shows as: `system` follows the device. */
export function resolveTheme(theme: ThemeId, systemDark: boolean): string {
  if (theme === "system") return systemDark ? "dark" : "light";
  return theme;
}

export function pickerIdFor(theme: ThemeId): ThemeInfo["id"] {
  return theme === "system" || theme === "light" || theme === "dark" ? "calm" : theme;
}
