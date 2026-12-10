import { unzipSync, strFromU8 } from "fflate";
import { describe, expect, it } from "vitest";
import {
  activitiesCsv,
  bodyCsv,
  buildZip,
  readme,
  toCsv,
  type ExportActivity,
} from "./export-files";

const run = (o: Partial<ExportActivity> = {}): ExportActivity => ({
  id: "r1",
  started_at: "2026-12-07T23:30:00Z",
  name: "Evening run",
  run_type: "easy",
  distance_m: 3720,
  moving_s: 1905,
  elapsed_s: 2000,
  avg_pace_s_per_km: 512,
  avg_hr: 151.4,
  max_hr: 170,
  ascent_m: 12.5,
  perceived_effort: 4,
  notes: null,
  source: "fit",
  file_sha256: "abc",
  ...o,
});

describe("toCsv", () => {
  it("quotes commas, quotes and new lines, and leaves null empty", () => {
    expect(toCsv(["h"], [["a,b", 'say "hi"', "l1\nl2", null, 3]])).toBe(
      'h\r\n"a,b","say ""hi""","l1\nl2",,3\r\n',
    );
  });
});

describe("activitiesCsv", () => {
  it("has the header and one readable row per run in the local date", () => {
    const [header, row, end] = activitiesCsv(
      [run({ notes: "hills, windy" })],
      "Europe/Berlin",
    ).split("\r\n");
    expect(header).toBe(
      "Date,Name,Run type,Distance (km),Moving time,Elapsed time,Average pace (/km),Average heart rate,Max heart rate,Elevation gain (m),Perceived effort,Notes,Source,Id",
    );
    expect(row).toBe(
      '2026-12-08,Evening run,easy,3.72,31:45,33:20,8:32,151,170,13,4,"hills, windy",fit,r1',
    );
    expect(end).toBe("");
  });

  it("leaves missing values empty", () => {
    const row = activitiesCsv(
      [
        run({
          avg_pace_s_per_km: null,
          avg_hr: null,
          max_hr: null,
          ascent_m: null,
          perceived_effort: null,
          moving_s: null,
        }),
      ],
      "UTC",
    ).split("\r\n")[1];
    expect(row).toBe("2026-12-07,Evening run,easy,3.72,,33:20,,,,,,,fit,r1");
  });
});

describe("bodyCsv", () => {
  it("has the header and the values", () => {
    expect(
      bodyCsv([
        {
          measured_on: "2026-12-10",
          weight_kg: 73,
          body_fat_pct: null,
          resting_hr: 52,
          note: "am",
        },
      ]),
    ).toBe("Date,Weight (kg),Body fat (%),Resting heart rate,Note\r\n2026-12-10,73,,52,am\r\n");
  });
});

describe("readme", () => {
  const UNITS =
    "Distances are in metres, times in seconds, heart rate in beats per minute, weight in kg.";
  it("lists missing originals", () => {
    const text = readme({
      exportedOn: "2026-12-10",
      missing: [{ name: "Evening run", date: "2026-12-07" }],
    });
    expect(text).toContain("2026-12-10");
    expect(text).toContain("Original files not included:");
    expect(text).toContain("2026-12-07 Evening run");
    expect(text).toContain(UNITS);
  });

  it("has no missing line when all originals are there", () => {
    const text = readme({ exportedOn: "2026-12-10", missing: [] });
    expect(text).not.toContain("Original files not included:");
    expect(text).toContain(UNITS);
  });
});

describe("buildZip", () => {
  it("round-trips text and bytes", () => {
    const out = unzipSync(buildZip({ "a.txt": "hé", "b.bin": new Uint8Array([1, 2]) }));
    expect(strFromU8(out["a.txt"])).toBe("hé");
    expect([...out["b.bin"]]).toEqual([1, 2]);
  });
});
