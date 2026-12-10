/** All engine thresholds live here; rule files import them rather than hard-coding numbers. */
export const ENGINE_VERSION = "4.1.0";

/** A run segment shorter than this is not a running stretch. */
export const MIN_STRETCH_S = 30;
export const RUNNING_SPORTS: readonly string[] = ["running", "trail_running", "treadmill"];

/**
 * Comparison with earlier runs (Phase 5). Distances are fractions; a pace change of at most
 * paceNoise and a heart-rate change of at most hrNoiseBpm read as normal day-to-day variation.
 */
export const COMPARISON = {
  similarDistance: 0.15,
  routeDistance: 0.1,
  routeStartM: 200,
  lastN: 5,
  minSimilar: 2,
  paceNoise: 0.02,
  hrNoiseBpm: 3,
  runShareChangePoints: 5,
};

/** Below either of these (or fewer than MIN_ASSESSED assessed rules) there is not enough data. */
export const MIN_DISTANCE_M = 1000;
export const MIN_MOVING_S = 600;
export const MIN_ASSESSED = 2;

/**
 * Stream intervals slower than this (m/s) count as stopped (auto-pause, standing still, a long
 * recording gap with no distance gain) and are left out of half and opening paces. The FIT parser
 * keeps record timestamps across pauses, so elapsed stream time would otherwise read as slow running.
 */
export const MIN_MOVING_SPEED_MS = 0.5;

/** Heart-rate drift (rule H1) inputs shared through the context. */
export const H1 = {
  skipFirstS: 600,
  minMovingS: 2400,
  strengthUnder: 0.03,
  watchFrom: 0.05,
  problemOver: 0.08,
  priority: 25,
};

/** Heart-rate zone rules. Shares are fractions of time in zone. */
export const H2 = {
  types: ["easy", "recovery", "long"],
  watchOver: 0.3,
  problemOver: 0.5,
  priority: 15,
};
export const H3 = { types: ["tempo", "intervals", "race"], watchUnder: 0.2, priority: 35 };
export const H4 = { types: ["easy"], strengthFrom: 0.8, priority: 45 };

/** Pacing rules. Priority: lower sorts first within a group. */
export const P1 = {
  minDistanceM: 3000,
  cvMax: 0.03,
  cvMaxStretches: 0.05,
  minStretches: 4,
  minSplits: 3,
  largeAscentM: 20,
  priority: 40,
};
export const P2 = { minDistanceM: 3000, watchFrom: 0.05, problemOver: 0.08, priority: 10 };
export const P3 = { fasterBy: 0.02, maxDrift: 0.05, priority: 30 };
export const P4 = { fasterBy: 0.08, openingFraction: 0.1, priority: 20 };

/** Cadence rules. */
export const C1 = {
  fastPaceSPerKm: 390,
  watchUnder: 160,
  okFrom: 170,
  priority: 55,
};
export const C2 = { dropOver: 0.05, priority: 50 };

/** Data-quality rules (never counted as assessed). */
export const D1 = {
  lockWithinBpm: 5,
  lockMinS: 300,
  jumpBpm: 30,
  jumpMinCount: 3,
  priority: 70,
};
export const D2 = { gapShareOver: 0.05, maxIntervalS: 60, priority: 75 };

/** Run/walk rules. W2 compares running heart rate with maximum heart rate. */
export const W1 = { priority: 80 };

/** Comparison rules (Phase 5); thresholds are in COMPARISON. */
export const E1 = { priority: 5 };
export const E2 = { priority: 22 };
export const E3 = { priority: 18 };
export const W3 = { priority: 60 };
export const W2 = {
  watchFrom: 0.85,
  problemFrom: 0.92,
  excludedTypes: ["tempo", "intervals", "race"],
  priority: 12,
};

/**
 * Period rules (Phase 6) over the selected Trends range. Shares and changes are fractions.
 * Computed on view and never stored, so they carry no engine version.
 */
export const PERIOD = {
  minWeeks: 4,
  T1: { problemUnder: 2, strengthFrom: 3, maxGapDays: 7, priority: 20, gapPriority: 25 },
  T2: { previousWeeks: 4, problemOver: 0.3, watchOver: 0.2, strengthWithin: 0.1, priority: 10 },
  T3: { problemUnder: 0.7, strengthFrom: 0.75, minRuns: 3, priority: 30 },
  T4: { weeks: 8, change: 0.02, minRunsPerHalf: 2, priority: 40 },
  T5: { watchFromDays: 5, priority: 15 },
};

/** Doubtful heart-rate data (rule D1) downgrade. */
export const D1_DOWNGRADE_CODES = ["H1", "H2", "W2"] as const;
export const D1_DOWNGRADE_SENTENCE = "Heart-rate data looked doubtful on this run.";
