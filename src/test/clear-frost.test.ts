import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const css = readFileSync("src/styles/clear-frost.css", "utf8");
const main = readFileSync("src/main.tsx", "utf8");

describe("clear frost on desktop scene themes", () => {
  it("loads after the desktop kit", () => {
    expect(main.indexOf("clear-frost.css")).toBeGreaterThan(main.indexOf("desktop-kit.css"));
  });
  it("is desktop only", () => {
    expect(css).toContain("@media (min-width: 768px) and (not (pointer: coarse))");
  });
  it("covers the eleven other scene themes and no legacy theme", () => {
    for (const t of ["glass", "cosmic", "hazy", "swarms", "lavalamp", "war", "osaka", "jungle", "island", "hacker", "horror"]) {
      expect(css).toContain(`[data-theme='${t}']`);
    }
    for (const t of ["system", "light", "minimal", "scroller", "winter"]) {
      expect(css).not.toContain(`[data-theme='${t}']`);
    }
  });
  it("clears the box fill and keeps the top pill solid", () => {
    expect(css).toContain("--tint-bento: 0 !important");
    expect(css).toContain("--nav-glass-base: var(--feed-nav-fill) !important");
  });
});
