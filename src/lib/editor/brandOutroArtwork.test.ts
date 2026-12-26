import { afterEach, expect, it, vi } from "vitest";
import { loadBrandOutroArtwork } from "./brandOutroArtwork";

const url = "https://cdn.example/creator.jpg";

function setup() {
  const drawImage = vi.fn();
  const canvas = { width: 0, height: 0, getContext: () => ({ drawImage }) };
  const path = { setAttribute: vi.fn(), getTotalLength: () => 8, getPointAtLength: () => ({ x: 956, y: 828 }) };
  vi.stubGlobal("document", { createElementNS: () => path, createElement: () => canvas });
  const image = {
    naturalWidth: 1200, naturalHeight: 800, removeAttribute: vi.fn(),
    onload: null as (() => void) | null, onerror: null as (() => void) | null,
  };
  vi.stubGlobal("Image", function Image() { return image; });
  return { canvas, image, drawImage };
}

afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

it("crops a single creator photo and only reuses the official mark", async () => {
  const { canvas, image, drawImage } = setup();
  const first = loadBrandOutroArtwork(url);
  expect(image).toMatchObject({ crossOrigin: "anonymous", referrerPolicy: "no-referrer", src: url });
  image.onload!();
  const result = await first;
  expect(result.logo).toHaveLength(3);
  expect(result.avatar).toBe(canvas);
  expect(drawImage).toHaveBeenCalledWith(image, 200, 0, 800, 800, 0, 0, 512, 512);
  const next = await loadBrandOutroArtwork();
  expect(next.logo).toBe(result.logo);
  expect(next.avatar).toBeUndefined();
});

it("keeps the mark and credit when the photo fails, times out or is cancelled", async () => {
  vi.useFakeTimers();
  const { image } = setup();
  const failed = loadBrandOutroArtwork(url);
  image.onerror!();
  expect((await failed).avatar).toBeUndefined();
  const slow = loadBrandOutroArtwork(url);
  vi.advanceTimersByTime(2500);
  expect((await slow).avatar).toBeUndefined();
  const controller = new AbortController();
  const cancelled = loadBrandOutroArtwork(url, controller.signal);
  controller.abort();
  expect((await cancelled).avatar).toBeUndefined();
  expect(image.removeAttribute).toHaveBeenCalledWith("src");
  expect((await loadBrandOutroArtwork("default-avatar")).avatar).toBeUndefined();
});
