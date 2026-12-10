import { Encoder, Profile, Utils } from "@garmin/fitsdk";

export type FitSpec = {
  /** Number of `record` messages. */
  records: number;
  gps: boolean;
  enhanced: boolean;
  /** Write a `session` message. */
  session: boolean;
  /** Write `record` messages. */
  recordMessages: boolean;
  /** Write `time_in_zone`, `user_profile`, `split` and `split_summary` messages. */
  watchExtras: boolean;
  startTime: Date;
  localOffsetMin: number;
};

const DEG_TO_SEMI = 2 ** 31 / 180;
// Recording interval cycle: 1 to 14 s, median 5 (the Forerunner 55's "smart recording").
const STEPS = [5, 5, 5, 4, 6, 5, 1, 14, 5, 5];
const HR_CYCLE = [148, 158, 168, 158];

/** A synthetic Forerunner 55 run/walk activity file. The location is made up. */
export function buildFitFile(overrides: Partial<FitSpec> = {}): Uint8Array {
  const spec: FitSpec = {
    records: 546,
    gps: true,
    enhanced: true,
    session: true,
    recordMessages: true,
    watchExtras: true,
    startTime: new Date("2026-11-07T04:30:00.000Z"),
    localOffsetMin: 120,
    ...overrides,
  };
  const t0 = spec.startTime.getTime();
  const at = (s: number) => new Date(t0 + s * 1000);

  const offsets: number[] = [0];
  for (let i = 1; i < spec.records; i++)
    offsets.push(offsets[i - 1] + STEPS[(i - 1) % STEPS.length]);
  const elapsed = offsets[offsets.length - 1] || 1;
  const totalDistance = 5240;
  const e = new Encoder();
  const put = (num: number, mesg: Record<string, unknown>) =>
    e.onMesg(num, mesg as Parameters<Encoder["onMesg"]>[1]);

  put(Profile.MesgNum.FILE_ID, {
    type: "activity",
    manufacturer: "garmin",
    product: 3869,
    serialNumber: 1234567,
    timeCreated: at(0),
  });
  put(Profile.MesgNum.DEVICE_INFO, {
    timestamp: at(0),
    deviceIndex: "creator",
    manufacturer: "garmin",
    product: 3869,
    softwareVersion: 11.03,
  });

  if (spec.recordMessages) {
    offsets.forEach((s, i) => {
      const f = elapsed ? s / elapsed : 0;
      const rec: Record<string, unknown> = {
        timestamp: at(s),
        distance: totalDistance * f,
        heartRate: HR_CYCLE[i % HR_CYCLE.length],
        cadence: 67,
        fractionalCadence: 0.6875,
      };
      const speed = totalDistance / elapsed;
      const alt = 1500 + Math.round(8 * Math.sin(f * 6));
      if (spec.enhanced) {
        rec.enhancedSpeed = speed;
        rec.enhancedAltitude = alt;
      } else {
        rec.speed = speed;
        rec.altitude = alt;
      }
      if (spec.gps) {
        rec.positionLat = Math.round((10 + 0.01 * Math.sin(f * 6.283)) * DEG_TO_SEMI);
        rec.positionLong = Math.round((10 + 0.01 * Math.cos(f * 6.283) + f * 0.002) * DEG_TO_SEMI);
      }
      put(Profile.MesgNum.RECORD, rec);
    });
  }

  // Six laps: five of 1000 m and a short last one.
  for (let k = 0; k < 6; k++) {
    const dist = k < 5 ? 1000 : 240;
    const lapStart = (k * 1000 * elapsed) / totalDistance;
    put(Profile.MesgNum.LAP, {
      timestamp: at(lapStart),
      startTime: at(lapStart),
      totalElapsedTime: (dist * elapsed) / totalDistance,
      totalTimerTime: (dist * 2700) / totalDistance,
      totalDistance: dist,
      avgHeartRate: 158,
      maxHeartRate: 175,
      avgCadence: 67,
      totalAscent: 5,
    });
  }

  if (spec.watchExtras) {
    // 10 run and 12 walk segments, alternating.
    const kinds = ["rwdRun", "rwdWalk"];
    let startS = 0;
    for (let i = 0; i < 22; i++) {
      const run = i % 2 === 0 && i / 2 < 10;
      const kind = run ? kinds[0] : kinds[1];
      const dur = 2700 / 22;
      const dist = run ? 390 : 1340 / 12;
      put(Profile.MesgNum.SPLIT, {
        splitType: kind,
        startTime: at(startS),
        totalElapsedTime: dur,
        totalTimerTime: dur,
        totalDistance: dist,
        avgSpeed: dist / dur,
        avgHeartRate: run ? 168 : 152,
      });
      startS += dur;
    }
    put(Profile.MesgNum.USER_PROFILE, {
      gender: "male",
      height: 1.75,
      weight: 70.1,
      restingHeartRate: 60,
    });
    put(Profile.MesgNum.TIME_IN_ZONE, {
      timestamp: at(elapsed),
      referenceMesg: "session",
      // In bpm, as a real Forerunner 55 writes them, even when hrCalcType is percentMaxHr.
      hrZoneHighBoundary: [100, 120, 140, 160, 180, 200],
      hrCalcType: "percentMaxHr",
      maxHeartRate: 200,
      restingHeartRate: 60,
      timeInHrZone: [0, 60, 900, 1200, 400, 54],
    });
  }

  if (spec.session) {
    const s: Record<string, unknown> = {
      timestamp: at(elapsed),
      startTime: at(0),
      sport: "running",
      subSport: spec.gps ? "generic" : "treadmill",
      totalElapsedTime: elapsed,
      totalTimerTime: 2700,
      totalDistance,
      avgHeartRate: 158,
      maxHeartRate: 176,
      avgCadence: 67,
      avgFractionalCadence: 0.6875,
      totalAscent: 31,
      totalDescent: 28,
      totalCalories: 380,
      avgTemperature: 24,
    };
    if (spec.gps) {
      s.startPositionLat = Math.round(10 * DEG_TO_SEMI);
      s.startPositionLong = Math.round(10 * DEG_TO_SEMI);
    }
    put(Profile.MesgNum.SESSION, s);
  }

  put(Profile.MesgNum.ACTIVITY, {
    timestamp: at(elapsed),
    // Local timestamps are plain FIT seconds (no Date conversion), local time read as if UTC.
    localTimestamp: (t0 + elapsed * 1000 - Utils.FIT_EPOCH_MS) / 1000 + spec.localOffsetMin * 60,
    totalTimerTime: 2700,
    numSessions: 1,
    type: "manual",
    event: "activity",
    eventType: "stop",
  });

  return e.close();
}
