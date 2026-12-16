import { z } from "@/lib/zod";
import { estimateMaxHr } from "./hr-zones";
import { THEME_IDS } from "./themes";

/** Form values arrive as strings: blank means "not set". */
const optionalInt = (min: number, max: number) =>
  z.preprocess(
    (v) => (v === "" || v == null ? null : typeof v === "string" ? Number(v) : v),
    z.number().int().min(min).max(max).nullable(),
  );

const optionalText = (max: number) =>
  z.preprocess((v) => {
    if (typeof v !== "string") return null;
    const t = v.trim();
    return t === "" ? null : t;
  }, z.string().max(max).nullable());

const isKnownTimeZone = (tz: string) => {
  try {
    new Intl.DateTimeFormat(undefined, { timeZone: tz });
    return true;
  } catch {
    return false;
  }
};

export const profileInputSchema = z
  .object({
    display_name: optionalText(80),
    birth_year: optionalInt(1920, 2020),
    max_hr: optionalInt(120, 230),
    resting_hr: optionalInt(30, 100),
    units: z.enum(["metric", "imperial"]),
    timezone: z.string().refine(isKnownTimeZone, "Unknown time zone"),
    hr_zone_method: z.enum(["watch", "reserve"]),
    theme: z.enum(THEME_IDS),
  })
  .superRefine((p, ctx) => {
    if (p.max_hr != null && p.resting_hr != null && p.resting_hr >= p.max_hr) {
      ctx.addIssue({
        code: "custom",
        path: ["resting_hr"],
        message: "Resting heart rate must be below maximum heart rate",
      });
    }
  });

export type ProfileInput = z.infer<typeof profileInputSchema>;

/** The max heart rate to use: the entered value, else an estimate from birth year. */
export function resolveMaxHr(
  p: { max_hr: number | null; birth_year: number | null },
  now: Date = new Date(),
): { value: number | null; source: "manual" | "estimated" } {
  if (p.max_hr != null) return { value: p.max_hr, source: "manual" };
  if (p.birth_year != null) return { value: estimateMaxHr(p.birth_year, now), source: "estimated" };
  return { value: null, source: "estimated" };
}
