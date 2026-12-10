/** One body measurement entry; at most one per date. */
export type BodyEntry = {
  id: string;
  /** Local date, YYYY-MM-DD. */
  measuredOn: string;
  weightKg: number;
  bodyFatPct: number | null;
  restingHr: number | null;
  note: string | null;
};

export type Sex = "female" | "male" | "other";

export type BodyDetails = {
  heightCm: number | null;
  sex: Sex | null;
  /** The resting heart rate in Settings. */
  restingHr: number | null;
};
