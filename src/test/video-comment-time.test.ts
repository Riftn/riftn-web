import { describe, expect, it } from "vitest";
import { commentTime, seekPostVideo } from "@/lib/video-comment-time";
import { watchChapters } from "@/lib/watch-chapters";

describe("video comment links", () => {
  it("accepts the player clock at the start of a reply", () => {
    expect(commentTime("0:00 First shot")).toEqual({ label: "0:00", seconds: 0 });
    expect(commentTime("12:34")).toEqual({ label: "12:34", seconds: 754 });
    expect(commentTime("1:02:03 @riftn")).toEqual({ label: "1:02:03", seconds: 3723 });
  });

  it("leaves malformed values, prose, ratios and links intact", () => {
    for (const text of ["", "0:60", "1:60:12", "16:9", "0:18am", "at 0:18", "https://riftn.com/0:18"]) {
      expect(commentTime(text)).toBeNull();
    }
  });
});

it("seeks the mounted video without starting it or passing its end", () => {
  const player = document.createElement("video");
  Object.defineProperty(player, "duration", { value: 30 });
  document.body.appendChild(player);
  try {
    seekPostVideo(player, 18);
    expect(player.currentTime).toBe(18);
    expect(player.paused).toBe(true);
    for (const at of [NaN, Infinity, -1, 30, 31]) seekPostVideo(player, at);
    expect(player.currentTime).toBe(18);
  } finally {
    player.remove();
  }
  seekPostVideo(player, 0);
  expect(player.currentTime).toBe(18);
});

it("prefers creator chapters, sorts real metadata and skips empty or invalid entries", () => {
  const chapters = [
    { title: "City", start: 15 }, { title: "Again", start: 15 },
    { title: "Open", start: 0 }, { title: "", start: 8 }, { title: "End", start: 32 },
  ];
  expect(watchChapters("0:18 A favourite shot", chapters, 30)).toEqual([chapters[2], chapters[0]]);
  expect(watchChapters("0:00 - Start\n0:08 Climb", chapters, 30)).toEqual([
    { title: "Start", start: 0 }, { title: "Climb", start: 8 },
  ]);
  expect(watchChapters("No chapters", [], 30)).toEqual([]);
});
