import { H1, MIN_MOVING_SPEED_MS, MIN_STRETCH_S, RUNNING_SPORTS } from "./config";
import type { Stream } from "@/lib/activity/types";
import type { AnalysisInput, AnalysisSegment } from "./types";

export type AnalysisContext = {
  runningStretches: AnalysisSegment[];
  isRunning: boolean;
  runningSampleMask: boolean[] | null;
  halves: { firstPaceSPerKm: number; secondPaceSPerKm: number } | null;
  drift: number | null;
};

function mean(values: number[]): number {
  return values.reduce((a, b) => a + b, 0) / values.length;
}

function runWalkHalves(stretches: AnalysisSegment[]): AnalysisContext["halves"] {
  if (stretches.length < 2) return null;
  const total = stretches.reduce((a, s) => a + s.distanceM, 0);
  if (total <= 0) return null;
  const half = total / 2;
  // Midpoint method: the stretch crossing the midpoint is apportioned by distance, time pro rata.
  let covered = 0;
  let firstS = 0;
  let secondS = 0;
  for (const s of stretches) {
    if (s.distanceM <= 0) {
      if (covered < half) firstS += s.durationS;
      else secondS += s.durationS;
      continue;
    }
    const toFirst = Math.min(Math.max(half - covered, 0), s.distanceM);
    const fraction = toFirst / s.distanceM;
    firstS += s.durationS * fraction;
    secondS += s.durationS * (1 - fraction);
    covered += s.distanceM;
  }
  const halfKm = half / 1000;
  return { firstPaceSPerKm: firstS / halfKm, secondPaceSPerKm: secondS / halfKm };
}

/** Cumulative distance and moving time (stopped intervals left out) at each sample that has a distance. */
export type MovingTimeline = { dist: number[]; moving: number[] };

export function movingTimeline(stream: Stream): MovingTimeline {
  const dist: number[] = [];
  const moving: number[] = [];
  let prevT = 0;
  let acc = 0;
  for (let i = 0; i < stream.t.length; i++) {
    const d = stream.dist[i];
    if (d == null) continue;
    if (dist.length > 0) {
      const dt = stream.t[i] - prevT;
      const speed = dt > 0 ? (d - dist[dist.length - 1]) / dt : 0;
      if (speed >= MIN_MOVING_SPEED_MS) acc += dt;
    }
    dist.push(d);
    moving.push(acc);
    prevT = stream.t[i];
  }
  return { dist, moving };
}

/** Moving time at a cumulative distance, interpolated; null when the stream never reaches it. */
export function movingTimeAt(timeline: MovingTimeline, distanceM: number): number | null {
  const { dist, moving } = timeline;
  for (let i = 0; i < dist.length; i++) {
    if (dist[i] < distanceM) continue;
    if (i === 0 || dist[i] === dist[i - 1]) return moving[i];
    const f = (distanceM - dist[i - 1]) / (dist[i] - dist[i - 1]);
    return moving[i - 1] + f * (moving[i] - moving[i - 1]);
  }
  return null;
}

function continuousHalves(input: AnalysisInput): AnalysisContext["halves"] {
  const stream = input.stream;
  if (!stream || input.distanceM <= 0) return null;
  const timeline = movingTimeline(stream);
  const half = input.distanceM / 2;
  const midM = movingTimeAt(timeline, half);
  if (midM == null) return null;
  const totalM = timeline.moving[timeline.moving.length - 1];
  const halfKm = half / 1000;
  return { firstPaceSPerKm: midM / halfKm, secondPaceSPerKm: (totalM - midM) / halfKm };
}

function computeDrift(input: AnalysisInput, mask: boolean[] | null): number | null {
  const stream = input.stream;
  if (!stream || !mask || input.movingS < H1.minMovingS) return null;
  const idx: number[] = [];
  for (let i = 0; i < stream.t.length; i++) {
    if (mask[i] && stream.t[i] >= H1.skipFirstS) idx.push(i);
  }
  if (idx.length < 2) return null;
  const mid = (stream.t[idx[0]] + stream.t[idx[idx.length - 1]]) / 2;
  const efficiency = (part: number[]): number | null => {
    const spd: number[] = [];
    const hr: number[] = [];
    for (const i of part) {
      const s = stream.spd[i];
      const h = stream.hr[i];
      if (s != null && h != null && h > 0) {
        spd.push(s);
        hr.push(h);
      }
    }
    return spd.length === 0 ? null : mean(spd) / mean(hr);
  };
  const first = efficiency(idx.filter((i) => stream.t[i] < mid));
  const second = efficiency(idx.filter((i) => stream.t[i] >= mid));
  if (first == null || second == null || first <= 0) return null;
  return 1 - second / first;
}

export function buildContext(input: AnalysisInput): AnalysisContext {
  const isRunning = RUNNING_SPORTS.includes(input.sport);
  const runningStretches = input.segments
    .filter((s) => s.kind === "run" && s.durationS >= MIN_STRETCH_S)
    .sort((a, b) => a.startOffsetS - b.startOffsetS);

  let runningSampleMask: boolean[] | null = null;
  if (input.stream) {
    runningSampleMask = input.stream.t.map(
      (t) =>
        !input.isRunWalk ||
        runningStretches.some((s) => t >= s.startOffsetS && t < s.startOffsetS + s.durationS),
    );
  }

  const halves = input.isRunWalk ? runWalkHalves(runningStretches) : continuousHalves(input);
  return {
    runningStretches,
    isRunning,
    runningSampleMask,
    halves,
    drift: computeDrift(input, runningSampleMask),
  };
}
