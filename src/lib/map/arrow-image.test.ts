import { describe, expect, it } from "vitest";
import { createArrowImage } from "./arrow-image";

function pixel(img: { width: number; data: Uint8Array }, x: number, y: number) {
  const o = (y * img.width + x) * 4;
  return [img.data[o], img.data[o + 1], img.data[o + 2], img.data[o + 3]];
}

describe("createArrowImage", () => {
  it("is a 32 px RGBA image by default with a transparent corner", () => {
    const img = createArrowImage();
    expect(img.width).toBe(32);
    expect(img.height).toBe(32);
    expect(img.data.length).toBe(img.width * img.height * 4);
    expect(pixel(img, 0, 0)[3]).toBe(0);
  });

  it("has opaque white fill and an opaque #16191D outline", () => {
    const img = createArrowImage();
    const px: number[][] = [];
    for (let y = 0; y < img.height; y++)
      for (let x = 0; x < img.width; x++) px.push(pixel(img, x, y));
    expect(px).toContainEqual([255, 255, 255, 255]);
    expect(px).toContainEqual([0x16, 0x19, 0x1d, 255]);
  });

  it("honours a custom size", () => {
    const img = createArrowImage(16);
    expect(img.width).toBe(16);
    expect(img.data.length).toBe(16 * 16 * 4);
  });
});
