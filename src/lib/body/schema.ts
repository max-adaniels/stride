import { z } from "@/lib/zod";
import { localDate } from "@/lib/trends/weeks";

/** A form string as a number: blank is null, anything unreadable is NaN (and fails the range). */
const toNumber = (v: unknown) => {
  if (v == null || (typeof v === "string" && v.trim() === "")) return null;
  return typeof v === "string" ? Number(v.trim()) : v;
};
const round1 = (n: number) => Math.round(n * 10) / 10;

/** A number in [min, max], rounded to `decimals`; blank allowed only when `optional`. */
function ranged(
  min: number,
  max: number,
  message: string,
  opts: { optional: boolean; integer: boolean },
) {
  return z.preprocess(
    toNumber,
    z
      .union([z.number(), z.null()], { error: message })
      .refine((n) => (n == null ? opts.optional : Number.isFinite(n) && n >= min && n <= max), {
        message,
      })
      .refine((n) => n == null || !opts.integer || Number.isInteger(n), { message })
      .transform((n) => (n == null ? null : round1(n))),
  );
}

const optionalText = (max: number) =>
  z.preprocess(
    (v) => {
      if (typeof v !== "string") return null;
      const t = v.trim();
      return t === "" ? null : t;
    },
    z.string().max(max, `Keep it under ${max} characters`).nullable(),
  );

export const WEIGHT_MESSAGE = "Weight must be between 30 and 300 kg";
export const DUPLICATE_DATE_MESSAGE = "You already have an entry for this date, edit it instead";

/** A measurement from the form. The date may not be after today in the owner's time zone. */
export function measurementSchema(timeZone: string, now: Date = new Date()) {
  const today = localDate(now.toISOString(), timeZone);
  return z.object({
    id: z.preprocess((v) => (typeof v === "string" && v !== "" ? v : null), z.string().nullable()),
    measured_on: z
      .string({ error: "Enter a date" })
      .regex(/^\d{4}-\d{2}-\d{2}$/, "Enter a date")
      .refine((d) => d <= today, "The date can't be in the future"),
    weight_kg: z.preprocess(
      (v) => toNumber(v) ?? Number.NaN,
      z
        .number({ error: WEIGHT_MESSAGE })
        .refine((n) => Number.isFinite(n) && n >= 30 && n <= 300, WEIGHT_MESSAGE)
        .transform(round1),
    ),
    body_fat_pct: ranged(3, 60, "Body fat must be between 3 and 60%", {
      optional: true,
      integer: false,
    }),
    resting_hr: ranged(30, 100, "Resting heart rate must be between 30 and 100", {
      optional: true,
      integer: true,
    }),
    note: optionalText(500),
  });
}

export type MeasurementInput = z.infer<ReturnType<typeof measurementSchema>>;

export const bodyDetailsSchema = z.object({
  height_cm: ranged(100, 250, "Height must be between 100 and 250 cm", {
    optional: true,
    integer: false,
  }),
  sex: z.preprocess(
    (v) => (v === "" || v == null ? null : v),
    z.enum(["female", "male", "other"]).nullable(),
  ),
});
