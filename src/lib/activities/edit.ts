import { z } from "@/lib/zod";
import { RUN_TYPES } from "./filters";

const blank = (v: unknown) => (typeof v === "string" && v.trim() === "" ? null : v);

/** The fields every activity may change. Form values arrive as strings. */
export const editSchema = z
  .object({
    name: z.string().trim().min(1, "Enter a name").max(120, "Names are limited to 120 characters"),
    runType: z.preprocess(blank, z.enum(RUN_TYPES).nullable()),
    perceivedEffort: z.preprocess(
      (v) => (blank(v) === null ? null : Number(v)),
      z
        .number("Enter a whole number from 1 to 10")
        .int("Enter a whole number from 1 to 10")
        .min(1, "Effort is from 1 to 10")
        .max(10, "Effort is from 1 to 10")
        .nullable(),
    ),
    notes: z.preprocess(
      (v) => (typeof v === "string" && v.trim() !== "" ? v.trim() : null),
      z.string().max(2000, "Notes are limited to 2000 characters").nullable(),
    ),
  })
  .transform((v) => ({
    name: v.name,
    run_type: v.runType,
    perceived_effort: v.perceivedEffort,
    notes: v.notes,
  }));

export type EditInput = z.output<typeof editSchema>;
