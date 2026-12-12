import { z } from "@/lib/zod";

/** A blank field is missing, not zero. */
const num = (message: string, check: (n: number) => boolean) =>
  z.preprocess(
    (v) => (typeof v === "string" && v.trim() !== "" ? Number(v) : undefined),
    z.number({ error: message }).refine((n) => Number.isFinite(n) && check(n), { message }),
  );

export const MAX_ZONES = 10;

/** The Add zone form, as FormData strings. */
export const zoneSchema = z.object({
  label: z.preprocess(
    (v) => (typeof v === "string" && v.trim() !== "" ? v.trim() : "Home"),
    z.string().max(40, { message: "Use 40 characters or fewer" }),
  ),
  lat: num("Enter a latitude from −90 to 90", (n) => n >= -90 && n <= 90),
  lng: num("Enter a longitude from −180 to 180", (n) => n >= -180 && n <= 180),
  radius_m: num(
    "Choose a radius from 100 to 1000 m",
    (n) => Number.isInteger(n) && n >= 100 && n <= 1000,
  ),
});
