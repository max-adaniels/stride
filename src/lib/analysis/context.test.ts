import { describe, expect, it } from "vitest";
import { buildContext } from "./context";
import { makeInput, seg, stoppedRunStream } from "./test-helpers";
import type { Stream } from "@/lib/activity/types";

function stream(
  n: number,
  step: number,
  f: (t: number) => { hr: number | null; spd: number },
): Stream {
  const t = Array.from({ length: n }, (_, i) => i * step);
  const vals = t.map(f);
  return {
    t,
    lat: t.map(() => null),
    lng: t.map(() => null),
    dist: t.map((x, i) => vals[i].spd * x),
    alt: t.map(() => null),
    hr: vals.map((v) => v.hr),
    cad: t.map(() => null),
    spd: vals.map((v) => v.spd),
  };
}

describe("buildContext", () => {
  it("running stretches drop run segments under 30 s and walk segments", () => {
    const ctx = buildContext(
      makeInput({
        isRunWalk: true,
        segments: [
          seg("run", 0, 120),
          seg("walk", 120, 60),
          seg("run", 180, 20),
          seg("run", 200, 30),
        ],
      }),
    );
    expect(ctx.runningStretches.map((s) => s.startOffsetS)).toEqual([0, 200]);
    expect(ctx.isRunning).toBe(true);
  });

  it("halves on run/walk apportion the stretch crossing the midpoint by distance", () => {
    const ctx = buildContext(
      makeInput({
        isRunWalk: true,
        segments: [
          seg("run", 0, 300, 1000),
          seg("run", 400, 360, 1000),
          seg("run", 900, 420, 1000),
        ],
      }),
    );
    expect(ctx.halves?.firstPaceSPerKm).toBeCloseTo(320, 6);
    expect(ctx.halves?.secondPaceSPerKm).toBeCloseTo(400, 6);
  });

  it("halves on a continuous run use the stream time at half distance", () => {
    const s = stream(11, 100, () => ({ hr: null, spd: 3 }));
    const ctx = buildContext(makeInput({ distanceM: 3000, movingS: 1000, stream: s }));
    // half = 1500 m reached at t = 500 s; pace 500 s / 1.5 km each half
    expect(ctx.halves?.firstPaceSPerKm).toBeCloseTo(500 / 1.5, 6);
    expect(ctx.halves?.secondPaceSPerKm).toBeCloseTo(500 / 1.5, 6);
  });

  it("halves leave out stopped time on a continuous run", () => {
    const ctx = buildContext(
      makeInput({ distanceM: 5000, movingS: 1800, stream: stoppedRunStream(4000) }),
    );
    expect(ctx.halves?.firstPaceSPerKm).toBeCloseTo(360, 3);
    expect(ctx.halves?.secondPaceSPerKm).toBeCloseTo(360, 3);
  });

  it("halves are null with fewer than 2 running stretches", () => {
    const ctx = buildContext(makeInput({ isRunWalk: true, segments: [seg("run", 0, 300, 1000)] }));
    expect(ctx.halves).toBeNull();
  });

  it("drift: a 50-minute stream at constant speed whose heart rate rises from 150 to 165 bpm gives drift close to 0.09", () => {
    const s = stream(301, 10, (t) => ({ hr: t < 1800 ? 150 : 165, spd: 3 }));
    const ctx = buildContext(makeInput({ distanceM: 9000, movingS: 3000, stream: s }));
    expect(ctx.drift).toBeCloseTo(0.0909, 3);
  });

  it("drift is null for a 39-minute run or a stream without heart rate", () => {
    const s = stream(301, 10, (t) => ({ hr: t < 1800 ? 150 : 165, spd: 3 }));
    expect(buildContext(makeInput({ movingS: 2340, stream: s })).drift).toBeNull();
    const noHr = stream(301, 10, () => ({ hr: null, spd: 3 }));
    expect(buildContext(makeInput({ movingS: 3000, stream: noHr })).drift).toBeNull();
  });
});
