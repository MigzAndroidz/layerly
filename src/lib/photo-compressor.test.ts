import { afterEach, expect, it, vi } from "vitest";
import { compressPhoto } from "./photo-compressor";
import { MAX_PHOTO_BYTES } from "./schemas";

const source = new Blob(["original"], { type: "image/jpeg" });
const webp = new Blob([Buffer.from("UklGRiQAAABXRUJQVlA4IBgAAAAwAQCdASoBAAEAAUAmJaQAA3AA/v02aAA=", "base64")], { type: "image/webp" });
const jpeg = new Blob([Buffer.from("/9j/2wBDAAYEBQYFBAYGBQYHBwYIChAKCgkJChQODwwQFxQYGBcUFhYaHSUfGhsjHBYWICwgIyYnKSopGR8tMC0oMCUoKSj/2wBDAQcHBwoIChMKChMoGhYaKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCj/wAARCAAIAAgDASIAAhEBAxEB/8QAFQABAQAAAAAAAAAAAAAAAAAAAAf/xAAUEAEAAAAAAAAAAAAAAAAAAAAA/8QAFAEBAAAAAAAAAAAAAAAAAAAAAP/EABQRAQAAAAAAAAAAAAAAAAAAAAD/2gAMAwEAAhEDEQA/AIUAD//Z", "base64")], { type: "image/jpeg" });
const oversized = new Blob([new Uint8Array(MAX_PHOTO_BYTES + 1)], { type: "image/webp" });
const png = new Blob(["PNG"], { type: "image/png" });

function mockCanvas(encode: Blob | null | ((type: string) => Blob | null), ...rest: (Blob | null)[]) {
  const outputs = [encode, ...rest];
  const image = { width: 2400, height: 3600, close: vi.fn() };
  const drawImage = vi.fn();
  const toBlob = vi.fn((callback: BlobCallback, type?: string) => {
    const next = outputs.length > 1 ? outputs.shift()! : outputs[0];
    callback(typeof next === "function" ? next(type ?? "") : next);
  });
  const canvas = { width: 0, height: 0, getContext: () => ({ drawImage }), toBlob };
  vi.stubGlobal("createImageBitmap", vi.fn().mockResolvedValue(image));
  vi.stubGlobal("document", { createElement: () => canvas });
  return { image, drawImage, toBlob };
}

afterEach(() => { vi.unstubAllGlobals(); });

it("reduces quality then resizes from the original, returning only a valid WebP", async () => {
  const { image, drawImage, toBlob } = mockCanvas(oversized, oversized, webp);
  await expect(compressPhoto(source)).resolves.toBe(webp);
  expect(drawImage.mock.calls).toEqual([[image, 0, 0, 800, 1200], [image, 0, 0, 600, 900]]);
  expect(toBlob).toHaveBeenCalledWith(expect.any(Function), "image/webp", expect.any(Number));
  expect(image.close).toHaveBeenCalledOnce();
});

it("never upscales smaller photos", async () => {
  const { image, drawImage } = mockCanvas(webp);
  image.width = 140;
  image.height = 50;
  await compressPhoto(source);
  expect(drawImage).toHaveBeenCalledWith(image, 0, 0, 140, 50);
});

it("falls back to JPEG when the browser substitutes another format for WebP", async () => {
  const { toBlob } = mockCanvas((type) => type === "image/jpeg" ? jpeg : png);
  await expect(compressPhoto(source)).resolves.toBe(jpeg);
  expect(toBlob).toHaveBeenCalledWith(expect.any(Function), "image/webp", expect.any(Number));
  expect(toBlob).toHaveBeenCalledWith(expect.any(Function), "image/jpeg", expect.any(Number));
});

it.each([oversized, png, new Blob(["bad"], { type: "image/webp" }), null])(
  "rejects oversized, unsupported or corrupt canvas output and releases the bitmap (%#)",
  async (output) => {
    const { image } = mockCanvas(output);
    await expect(compressPhoto(source)).rejects.toThrow();
    expect(image.close).toHaveBeenCalledOnce();
  },
);
