import { describe, expect, it } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { resolve } from 'node:path';

/* The owner's order of 27 December: every picture theme wears one glass, only
   the colour changes. System, System Light, Minimal and Light stay as they are. */
const SCENES = ['glass', 'cosmic', 'hazy', 'swarms', 'lavalamp', 'winter', 'war', 'osaka', 'jungle', 'island', 'hacker', 'horror'];
const styles = resolve(process.cwd(), 'src/styles');
const css = readFileSync(resolve(styles, 'scene-glass.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');

describe('scene glass', () => {
  it('names all twelve picture themes together, and nobody else', () => {
    const lists = [...css.matchAll(/html(?:\[data-focus-keys\])?:is\(((?:\[data-theme='\w+'\](?:, )?)+)\)/g)]
      .map(([, list]) => [...list.matchAll(/'(\w+)'/g)].map(([, name]) => name).sort());
    const full = lists.filter((list) => list.length > 3);
    expect(full.length).toBeGreaterThan(5);
    for (const list of full) expect(list).toEqual([...SCENES].sort());
    for (const other of ['system', 'light', 'minimal']) expect(css).not.toContain(`[data-theme='${other}']`);
  });

  it('gives a theme its colour and its light, never its own pane', () => {
    // --scene-dim (bright scenery turned down) and Jungle's old grain names are all a theme may set here.
    for (const [, theme, body] of css.matchAll(/html\[data-theme='(\w+)'\](?::not\(#_\))+ \{([^}]*)\}/g)) {
      const names = [...body.matchAll(/^\s*(--[\w-]+|[\w-]+):/gm)].map(([, name]) => name);
      for (const name of names) expect(`${theme} ${name}`).toMatch(/--scene-dim|--jungle-/);
    }
    for (const file of readdirSync(styles).filter((name) => name.endsWith('.css') && name !== 'scene-glass.css')) {
      const sheet = readFileSync(resolve(styles, file), 'utf8');
      expect(`${file} ${/--scene-(glass|dim)\s*:/.test(sheet)}`).toBe(`${file} false`);
    }
  });

  it('keeps an opaque pane for people who turn transparency off', () => {
    const reduced = css.slice(css.indexOf('prefers-reduced-transparency'));
    expect(reduced).toContain('--tint-bento: 1;');
    expect(reduced).toContain('--tint-glass-blur: none;');
  });
});
