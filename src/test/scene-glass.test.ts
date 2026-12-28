import { describe, expect, it } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { resolve } from 'node:path';

/* The owner's order of 27 December: every picture theme wears the clear glass of
   the first Winter Drops, only the colour changes. System, System Light, Minimal
   and Light stay as they are. */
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
    // --scene-dim (bright scenery turned down), Winter's white rim and own dark, and
    // Jungle's old grain names are all a theme may set here.
    for (const [, theme, body] of css.matchAll(/html\[data-theme='(\w+)'\](?::not\(#_\))+ \{([^}]*)\}/g)) {
      const names = [...body.matchAll(/^\s*(--[\w-]+|[\w-]+):/gm)].map(([, name]) => name);
      for (const name of names) expect(`${theme} ${name}`).toMatch(/--scene-dim|winter --(bento-rim|float-ink)$|--jungle-/);
    }
    for (const file of readdirSync(styles).filter((name) => name.endsWith('.css') && name !== 'scene-glass.css')) {
      const sheet = readFileSync(resolve(styles, file), 'utf8');
      expect(`${file} ${/--scene-(glass|dim)\s*:/.test(sheet)}`).toBe(`${file} false`);
    }
  });

  // Glass, not frost: it was made milkier twice, and twice it had to come back.
  // Words that are hard to read need less light behind them (--scene-dim), not
  // more blur or a fill.
  it('stays clear: a light blur, no fill, no milky sheen', () => {
    const recipe = css.slice(css.indexOf('{') + 1, css.indexOf('}'));
    expect(recipe).toContain('--tint-glass-blur: blur(5px) saturate(120%) brightness(var(--scene-dim));');
    expect(recipe).toContain('--tint-bento: 0;');
    expect(recipe).toContain('--tint-card: 0;');
    expect(recipe).toContain('--scene-glass: linear-gradient(var(--pane-tint), var(--pane-tint));');
    const clear = css.slice(0, css.indexOf('prefers-reduced-transparency')).replace(/--float-glass-blur:[^;]*;/g, '');
    // The bottom bar has posts passing under it, so it alone blurs a little more.
    expect([...clear.matchAll(/blur\((\d+)px\)/g)].map(([, px]) => Number(px)).sort((a, b) => a - b)).toEqual([5, 10]);
  });

  it('reaches the older boxes that carry a milky blur in their own classes', () => {
    expect(css).toContain("[class~='bg-white/[0.03]']");
    expect(css).toMatch(/\[class~='backdrop-blur-\[24px\]'\][^{]*\{[^}]*backdrop-filter: var\(--tint-glass-blur\)/);
    expect(readFileSync(resolve(process.cwd(), 'src/components/app/profile/ProfileHeader.tsx'), 'utf8')).toMatch(/data-profile-header[^>]*bg-white\/\[0\.03\] backdrop-blur-\[24px\]/);
  });

  it('turns the page behind an open drawer down without blurring it', () => {
    const veil = css.match(/\[data-vaul-overlay\][^{]*\{([^}]*)\}/)?.[1] ?? '';
    expect(veil).toContain('backdrop-filter: none !important');
    expect(veil).toContain('background: rgb(0 0 0 / 0.55) !important');
  });

  it('draws phone cards with the same light blur in the ready-made Winter picture', () => {
    const { uri } = JSON.parse(readFileSync(resolve(process.cwd(), 'src/assets/winter/portrait-frost.json'), 'utf8')) as { uri: string };
    // A picture blurred until the mountains are gone packs into 3 KB.
    expect(uri.length).toBeGreaterThan(8000);
  });

  it('keeps an opaque pane for people who turn transparency off', () => {
    const reduced = css.slice(css.indexOf('prefers-reduced-transparency'));
    expect(reduced).toContain('--tint-bento: 1;');
    expect(reduced).toContain('--tint-glass-blur: none;');
  });
});
