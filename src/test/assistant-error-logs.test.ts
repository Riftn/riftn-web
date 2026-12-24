import { describe, expect, it } from "vitest";
import { literal, screensIn, shapeRow, spreadOf } from "../../supabase/functions/assistant-error-logs/rows";

const at = "2026-12-24T01:00:00.000Z";

describe("error log reader", () => {
  it("hands over the failure without the person, the stack or the rest of the metadata", () => {
    const row = shapeRow({
      created_at: at, level: "error", component: "Feed", message: "Upload failed",
      stack_trace: "Error\n at FeedCard (https://riftn.com/assets/UploadPage-ab12.js:1:2)\n at Object.x",
      metadata: { platform: "ios", appVersion: "1.21.0", model: "iPhone 16", detail: "0xabc", client_time: "not a date" },
      user_address: "0xabc",
    } as never);
    expect(row).toEqual({
      at, level: "error", area: "Feed", message: "Upload failed", platform: "ios", appVersion: "1.21.0", updateFrom: null,
      screens: ["FeedCard", "UploadPage"],
    });
  });

  it("counts people, not rows", () => {
    const now = Date.parse("2026-12-24T02:00:00Z");
    const spread = spreadOf([
      { created_at: at, user_address: "0xA" }, { created_at: at, user_address: "0xa" },
      { created_at: "2026-12-20T00:00:00Z", user_address: null },
    ], 500, now);
    expect(spread).toEqual({ people: 2, last24h: 2, last7d: 3, lastSeen: at, capped: false });
  });

  it("treats typed wildcards as plain text and copes with no stack", () => {
    expect(literal("100%_*")).toBe("100___");
    expect(screensIn(null)).toEqual([]);
  });
});
