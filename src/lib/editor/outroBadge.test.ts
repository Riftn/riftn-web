import { afterEach, expect, it, vi } from "vitest";
import { badgeImage, riftnGoldBadge } from "@/lib/staking-badges";
import { badgeHoverArt } from "@/lib/badge-hover-art";

const lookup = vi.hoisted(() => vi.fn());
vi.mock("@/lib/api/dehub/users", () => ({ getAccountInfo: lookup }));
import { outroBadgeUrl } from "./outroBadge";

afterEach(() => { vi.useRealTimers(); lookup.mockReset(); });

it("uses the same art the site draws beside the name", async () => {
  lookup.mockResolvedValue({ badgeBalance: 50_000_000 });
  expect(await outroBadgeUrl("@sampo")).toBe(badgeHoverArt("Megalodon")!.poster);
  expect(lookup).toHaveBeenCalledWith("sampo");
  expect(await outroBadgeUrl("riftn")).toBe(riftnGoldBadge);
  lookup.mockResolvedValue({ badgeBalance: 10_000_000 });
  expect(await outroBadgeUrl("sampo")).toBe(badgeImage("Killer Whale"));
});

it("draws none when there is no badge, it is hidden, or the lookup fails or stalls", async () => {
  lookup.mockResolvedValue({ badgeBalance: 0 });
  expect(await outroBadgeUrl("sampo")).toBeNull();
  lookup.mockResolvedValue({ badgeBalance: 50_000_000, hideBadgeAndBalance: true });
  expect(await outroBadgeUrl("sampo")).toBeNull();
  lookup.mockRejectedValue(new Error("offline"));
  expect(await outroBadgeUrl("sampo")).toBeNull();
  expect(await outroBadgeUrl("")).toBeNull();
  vi.useFakeTimers();
  lookup.mockReturnValue(new Promise(() => {}));
  const stalled = outroBadgeUrl("sampo");
  await vi.advanceTimersByTimeAsync(2500);
  expect(await stalled).toBeNull();
  const controller = new AbortController();
  const cancelled = outroBadgeUrl("sampo", controller.signal);
  controller.abort();
  expect(await cancelled).toBeNull();
});
