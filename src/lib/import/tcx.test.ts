// @vitest-environment node
import { describe, expect, it } from "vitest";
import { parseTcx } from "./tcx";

const tp = (time: string, dist: number, hr: number, withPos = true) =>
  `<Trackpoint><Time>${time}</Time>${
    withPos
      ? `<Position><LatitudeDegrees>-26.2</LatitudeDegrees><LongitudeDegrees>28.0</LongitudeDegrees></Position>`
      : ""
  }<AltitudeMeters>1500</AltitudeMeters><DistanceMeters>${dist}</DistanceMeters><HeartRateBpm><Value>${hr}</Value></HeartRateBpm><Cadence>80</Cadence></Trackpoint>`;

const tcx = (withPos: boolean) => `<?xml version="1.0"?>
<TrainingCenterDatabase xmlns="http://www.garmin.com/xmlschemas/TrainingCenterDatabase/v2">
 <Activities><Activity Sport="Running"><Id>2026-11-07T16:00:00Z</Id>
  <Lap StartTime="2026-11-07T16:00:00Z"><TotalTimeSeconds>100</TotalTimeSeconds><DistanceMeters>300</DistanceMeters>
   <Track>
    ${tp("2026-11-07T16:00:00Z", 0, 130, withPos)}
    ${tp("2026-11-07T16:00:30Z", 100, 140, withPos)}
    ${tp("2026-11-07T16:01:00Z", 200, 150, withPos)}
    ${tp("2026-11-07T16:01:40Z", 300, 140, withPos)}
   </Track>
  </Lap>
 </Activity></Activities>
</TrainingCenterDatabase>`;

describe("parseTcx", () => {
  it("reads totals from the lap and the stream from the trackpoints", () => {
    const a = parseTcx(tcx(true), "run.tcx");
    expect(a.source).toBe("tcx");
    expect(a.sport).toBe("running");
    expect(a.startedAt).toBe("2026-11-07T16:00:00.000Z");
    expect(a.movingS).toBe(100);
    expect(a.elapsedS).toBe(100);
    expect(a.distanceM).toBe(300);
    expect(a.hasGps).toBe(true);
    expect(a.avgHr).toBe(140);
    expect(a.avgCadenceSpm).toBe(160);
    expect(a.stream!.t).toEqual([0, 30, 60, 100]);
    expect(a.stream!.dist).toEqual([0, 100, 200, 300]);
  });

  it("marks a file without positions as no GPS", () => {
    const a = parseTcx(tcx(false), "run.tcx");
    expect(a.hasGps).toBe(false);
    expect(a.stream!.lat.every((v) => v === null)).toBe(true);
  });

  it("rejects malformed XML and files with no trackpoints", () => {
    expect(() => parseTcx("<TrainingCenterDatabase>", "x.tcx")).toThrow("Not a valid TCX file");
    expect(() =>
      parseTcx(
        "<TrainingCenterDatabase><Activities><Activity Sport='Running'><Lap/></Activity></Activities></TrainingCenterDatabase>",
        "x.tcx",
      ),
    ).toThrow("Not a valid TCX file");
  });
});
