// @vitest-environment node
import { describe, expect, it } from "vitest";
import { parseGpx } from "./gpx";

const pt = (lat: number, time: string, extra = "", ele = 1500) =>
  `<trkpt lat="${lat}" lon="28.0"><ele>${ele}</ele><time>${time}</time>${extra}</trkpt>`;
const ext = (hr: number, cad: number) =>
  `<extensions><gpxtpx:TrackPointExtension><gpxtpx:hr>${hr}</gpxtpx:hr><gpxtpx:cad>${cad}</gpxtpx:cad></gpxtpx:TrackPointExtension></extensions>`;

const GPX = `<?xml version="1.0"?>
<gpx version="1.1" creator="test" xmlns="http://www.topografix.com/GPX/1/1" xmlns:gpxtpx="http://www.garmin.com/xmlschemas/TrackPointExtension/v1">
  <trk><name>Evening Run</name><type>running</type><trkseg>
    ${pt(-26.2, "2026-11-07T16:00:00Z", ext(130, 80))}
    ${pt(-26.1991, "2026-11-07T16:00:20Z", ext(140, 80))}
    ${pt(-26.1982, "2026-11-07T16:00:40Z", ext(150, 80))}
    ${pt(-26.1973, "2026-11-07T16:02:00Z", ext(140, 80))}
  </trkseg></trk>
</gpx>`;

describe("parseGpx", () => {
  const a = parseGpx(GPX, "run.gpx");

  it("reads time, distance by haversine, and the name", () => {
    expect(a.source).toBe("gpx");
    expect(a.name).toBe("Evening Run");
    expect(a.sport).toBe("running");
    expect(a.startedAt).toBe("2026-11-07T16:00:00.000Z");
    expect(a.hasGps).toBe(true);
    expect(Math.abs(a.distanceM - 300) / 300).toBeLessThan(0.01);
    expect(a.elapsedS).toBe(120);
  });

  it("excludes pauses over 30 s from moving time", () => {
    expect(a.movingS).toBe(40);
  });

  it("doubles running cadence and averages heart rate", () => {
    expect(a.avgCadenceSpm).toBe(160);
    expect(a.avgHr).toBe(140);
    expect(a.stream!.cad[0]).toBe(160);
    expect(a.stream!.t).toEqual([0, 20, 40, 120]);
  });

  it("sums ascent and descent from elevation changes", () => {
    const hilly = `<gpx><trk><trkseg>
      ${pt(-26.2, "2026-11-07T16:00:00Z", "", 1500)}
      ${pt(-26.1991, "2026-11-07T16:00:20Z", "", 1510)}
      ${pt(-26.1982, "2026-11-07T16:00:40Z", "", 1505)}
      ${pt(-26.1973, "2026-11-07T16:01:00Z", "", 1515)}
    </trkseg></trk></gpx>`;
    const h = parseGpx(hilly, "x.gpx");
    expect(h.ascentM).toBe(20);
    expect(h.descentM).toBe(5);
    expect(a.ascentM).toBe(0);
  });

  it("falls back to a default name when the track has none", () => {
    const b = parseGpx(GPX.replace("<name>Evening Run</name>", ""), "x.gpx");
    expect(b.name).toBe("Afternoon run"); // 16:00 with no offset information
  });

  it("rejects malformed XML and files with no points", () => {
    expect(() => parseGpx("<gpx><trk>", "x.gpx")).toThrow("Not a valid GPX file");
    expect(() => parseGpx("<gpx><trk><trkseg></trkseg></trk></gpx>", "x.gpx")).toThrow(
      "Not a valid GPX file",
    );
    expect(() => parseGpx("hello", "x.gpx")).toThrow("Not a valid GPX file");
  });
});
