import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useVideoDownload } from "./use-video-download";
import { useDownloadStore } from "@/lib/downloads/store";

const mocks = vi.hoisted(() => ({ render: vi.fn(), copy: vi.fn() }));
vi.mock("@/lib/editor/downloadVideo", () => ({ renderVideoDownload: mocks.render }));
vi.mock("@/lib/api/dehub/post-stats", () => ({ requestDownloadCopy: mocks.copy }));
const request = { url: "https://example.com/video.mp4", username: "creator", avatarUrl: "https://example.com/creator.jpg", title: "Clip" };
const output = () => ({ blob: new Blob(["video"], { type: "video/mp4" }), filename: "Clip.mp4" });
const item = () => useDownloadStore.getState().items[0];

beforeEach(() => {
  vi.clearAllMocks();
  useDownloadStore.setState({ items: [], hidden: false });
  const OriginalURL = URL;
  vi.stubGlobal("URL", class extends OriginalURL {
    static createObjectURL = vi.fn(() => "blob:download");
    static revokeObjectURL = vi.fn();
  });
  vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => undefined);
  vi.spyOn(console, "warn").mockImplementation(() => undefined);
});
afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); });

describe("video downloads", () => {
  it("queues the download and saves the on-device copy when there is no post", async () => {
    mocks.render.mockImplementation(async (_request, _signal, onProgress) => { onProgress(0.47, "Encoding frames"); return output(); });
    const { result } = renderHook(useVideoDownload);
    await act(async () => { await result.current(request); });
    await vi.waitFor(() => expect(item()?.state).toBe("done"));
    expect(mocks.copy).not.toHaveBeenCalled();
    expect(mocks.render).toHaveBeenCalledTimes(1);
    expect(HTMLAnchorElement.prototype.click).toHaveBeenCalledTimes(1);
    expect(item()).toMatchObject({ title: "Clip", bytes: 5, openUrl: "blob:download" });
  });

  it("falls back to the on-device copy when the server says the post is gated", async () => {
    mocks.copy.mockResolvedValue({ kind: "unavailable" });
    mocks.render.mockResolvedValue(output());
    const { result } = renderHook(useVideoDownload);
    await act(async () => { await result.current({ ...request, postId: "42" }); });
    await vi.waitFor(() => expect(item()?.state).toBe("done"));
    expect(mocks.copy).toHaveBeenCalledWith("42", expect.any(AbortSignal));
    expect(mocks.render.mock.calls[0][0]).toMatchObject({ avatarUrl: request.avatarUrl, username: "creator", postId: "42" });
    expect(mocks.render).toHaveBeenCalledTimes(1);
  });

  it("keeps the failure and its diagnostics, and Retry runs it again", async () => {
    mocks.render.mockImplementationOnce(async (_request, _signal, progress) => {
      progress(0.47, "Encoding frame 450"); throw new Error("Encoder stalled");
    }).mockResolvedValue(output());
    const { result } = renderHook(useVideoDownload);
    await act(async () => { await result.current(request); });
    await vi.waitFor(() => expect(item()?.state).toBe("failed"));
    expect(item().failedAt).toBeCloseTo(0.47);
    expect(console.warn).toHaveBeenCalledWith("[Video download] Failed", expect.objectContaining({ stage: "Encoding frame 450", progress: 0.47 }));
    useDownloadStore.getState().retry(item().id);
    await vi.waitFor(() => expect(item()?.state).toBe("done"));
    expect(mocks.render).toHaveBeenCalledTimes(2);
  });

  it("cancel aborts the work and removes the row quietly", async () => {
    let signal!: AbortSignal;
    mocks.render.mockImplementation((_request, currentSignal: AbortSignal) => {
      signal = currentSignal;
      return new Promise((_resolve, reject) => currentSignal.addEventListener("abort", () => reject(new DOMException("Cancelled", "AbortError")), { once: true }));
    });
    const { result } = renderHook(useVideoDownload);
    await act(async () => { await result.current(request); });
    await vi.waitFor(() => expect(mocks.render).toHaveBeenCalledTimes(1));
    useDownloadStore.getState().cancel(item().id);
    expect(signal.aborted).toBe(true);
    expect(useDownloadStore.getState().items).toEqual([]);
    expect(console.warn).not.toHaveBeenCalled();
  });
});
