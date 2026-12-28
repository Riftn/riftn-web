import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const css = readFileSync("src/styles/native-controls.css", "utf8");
const main = readFileSync("src/main.tsx", "utf8");

describe("tick boxes, sliders and lists drawn by the browser", () => {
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
    // Weight only where something has to be beaten: `accent-white` on a light
    // page, a theme's own `background: …` on a list, the browser's autofill blue.
    expect(heavy.filter((rule) => !/input\[type='range'\]|select:(not|where)\(|:autofill/.test(rule))).toEqual([]);
  });

  it("gives every list the same arrow, on both reading directions", () => {
    expect(css).toMatch(/select:not\([^)]*\) \{\s*appearance: none !important/);
    expect(css).toMatch(/\[dir='rtl'\] select/);
  });

  it("loads with the site, after the base styles", () => {
    expect(main.indexOf("./styles/native-controls.css")).toBeGreaterThan(main.indexOf("./index.css"));
  });
});
