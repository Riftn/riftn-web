import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const css = readFileSync("src/styles/native-controls.css", "utf8");
const main = readFileSync("src/main.tsx", "utf8");

describe("tick boxes and sliders drawn by the browser", () => {
  it("take the colour of the words around them, not the browser's blue", () => {
    expect(css).toMatch(/input\[type='range'\]\) \{\s*accent-color: currentColor/);
    expect(css).toMatch(/background: currentColor/);
  });

  it("covers the Checkbox part too, so there is one tick on the site", () => {
    expect(readFileSync("src/components/ui/checkbox.tsx", "utf8")).toContain("data-tick");
    expect(css).toMatch(/\[data-tick\]\[data-state='checked'\]/);
  });

  it("leaves the size and margin classes in charge", () => {
    const rules: string[] = css.replace(/\/\*[\s\S]*?\*\//g, "").match(/^[^\s{}@][^{}]*(?=\{)/gm) ?? [];
    const heavy = rules.filter((rule) => !rule.trim().startsWith(":where("));
    // Only the light slider has weight: it has to win over `accent-white`.
    expect(heavy).toHaveLength(1);
    expect(heavy[0]).toContain("input[type='range']");
  });

  it("loads with the site, after the base styles", () => {
    expect(main.indexOf("./styles/native-controls.css")).toBeGreaterThan(main.indexOf("./index.css"));
  });
});
