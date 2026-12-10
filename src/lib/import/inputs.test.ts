// @vitest-environment node
import { zipSync } from "fflate";
import { describe, expect, it } from "vitest";
import { expandInputs, type ImportItem } from "./inputs";

const bytes = (s: string) => new TextEncoder().encode(s);
const file = (name: string, data: Uint8Array | string) =>
  new File([typeof data === "string" ? bytes(data) : (data as BlobPart)], name);
async function collect(files: File[], signal?: AbortSignal): Promise<ImportItem[]> {
  const out: ImportItem[] = [];
  for await (const item of expandInputs(files, signal)) out.push(item);
  return out;
}

describe("expandInputs", () => {
  it("passes a plain .fit file through with its kind", async () => {
    const items = await collect([file("a.fit", "fit-bytes")]);
    expect(items).toEqual([{ name: "a.fit", kind: "fit", bytes: bytes("fit-bytes") }]);
  });

  it("recognises gpx and tcx by extension, ignoring case", async () => {
    const items = await collect([file("a.GPX", "<gpx/>"), file("b.Tcx", "<t/>")]);
    expect(items.map((i) => "kind" in i && i.kind)).toEqual(["gpx", "tcx"]);
  });

  it("reports an unsupported top-level file as an error item", async () => {
    const items = await collect([file("notes.txt", "hi")]);
    expect(items).toEqual([{ name: "notes.txt", error: expect.stringContaining("Unsupported") }]);
  });

  it("opens a zip and yields its FIT file", async () => {
    const zip = zipSync({ "1_ACTIVITY.fit": bytes("one") });
    const items = await collect([file("export.zip", zip)]);
    expect(items).toHaveLength(1);
    expect(items[0]).toMatchObject({ name: "export.zip/1_ACTIVITY.fit", kind: "fit" });
  });

  it("opens zips inside zips", async () => {
    const inner = zipSync({ "DI_CONNECT/uploads/9_ACTIVITY.fit": bytes("nested") });
    const outer = zipSync({ "part1.zip": inner });
    const items = await collect([file("full.zip", outer)]);
    expect(items).toHaveLength(1);
    expect(items[0]).toMatchObject({ kind: "fit" });
    expect((items[0] as { name: string }).name).toContain("9_ACTIVITY.fit");
  });

  it("silently skips macOS junk, directories and non-activity files inside zips", async () => {
    const zip = zipSync({
      "__MACOSX/x.fit": bytes("junk"),
      "._a.fit": bytes("junk"),
      "readme.txt": bytes("hi"),
      "a.fit": bytes("real"),
    });
    const items = await collect([file("z.zip", zip)]);
    expect(items.map((i) => i.name)).toEqual(["z.zip/a.fit"]);
  });

  it("yields an error item for an activity file over 25 MB without reading it", async () => {
    const big = new Uint8Array(26 * 1024 * 1024);
    const zip = zipSync({ "big.fit": big, "ok.fit": bytes("ok") });
    const items = await collect([file("z.zip", zip)]);
    const err = items.find((i) => "error" in i);
    expect(err).toMatchObject({ name: "z.zip/big.fit", error: expect.stringContaining("25 MB") });
    expect(items.some((i) => "kind" in i && i.name.endsWith("ok.fit"))).toBe(true);
  });

  it("yields one error item for a corrupt zip and carries on", async () => {
    const items = await collect([file("bad.zip", "this is not a zip"), file("a.fit", "x")]);
    expect(items[0]).toMatchObject({ name: "bad.zip", error: expect.stringContaining("zip") });
    expect(items[1]).toMatchObject({ name: "a.fit", kind: "fit" });
  });

  it("stops yielding once the signal is aborted", async () => {
    const ctl = new AbortController();
    const seen: string[] = [];
    for await (const item of expandInputs([file("a.fit", "1"), file("b.fit", "2")], ctl.signal)) {
      seen.push(item.name);
      ctl.abort();
    }
    expect(seen).toEqual(["a.fit"]);
  });
});
