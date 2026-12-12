// @vitest-environment node
import { describe, expect, it } from "vitest";
import { GET, generateStaticParams } from "./route";

const call = (name: string) =>
  GET(new Request(`http://x/icons/${name}`), { params: Promise.resolve({ name }) });

/** Width and height from a PNG's IHDR chunk. */
async function pngSize(res: Response) {
  const b = new Uint8Array(await res.arrayBuffer());
  expect([...b.slice(1, 4)].map((c) => String.fromCharCode(c)).join("")).toBe("PNG");
  const v = new DataView(b.buffer);
  return [v.getUint32(16), v.getUint32(20)];
}

describe("app icons", () => {
  it("builds the three manifest icons at build time", async () => {
    expect(await generateStaticParams()).toEqual([
      { name: "192.png" },
      { name: "512.png" },
      { name: "maskable-512.png" },
    ]);
  });

  it.each([
    ["192.png", 192],
    ["512.png", 512],
    ["maskable-512.png", 512],
  ])("draws %s as a %i px PNG", async (name, size) => {
    const res = await call(name);
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toBe("image/png");
    expect(await pngSize(res)).toEqual([size, size]);
  });

  it("refuses any other name", async () => {
    expect((await call("1024.png")).status).toBe(404);
  });
});
