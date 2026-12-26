#!/usr/bin/env node
/**
 * Measures each page's real layout and writes its loading placeholder.
 *
 *   node scripts/page-bones.mjs [--base https://riftn.com] [--only stats,tv]
 *                               [--size phone] [--look scene|immersive]
 *                               [--storage signed-in.json]
 *
 * Opens every page in page-bones-pages.mjs at phone, tablet, desktop and wide
 * desktop width, waits for it to settle, and saves where its text, pictures
 * and panels sit (see page-bones-extract.js) to src/data/page-bones/. The app
 * draws those as grey shapes while the page loads, so the placeholder is the
 * page's own layout. Run it again after a page's layout changes.
 *
 * --look scene measures the themes with a picture behind the page, whose
 * sections are glass panes, and --look immersive the Immersive theme, whose
 * pages have their own layout; every other theme shares one. --storage is a Playwright storage
 * state of a signed-in browser: only pages that differ once signed in
 * (SIGNED_IN in page-bones-pages.mjs) are measured, under "<key>@in".
 */
import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { CACHED, ROUTES, SIGNED_IN } from './page-bones-pages.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const OUT = join(here, '..', 'src', 'data', 'page-bones');
const extract = readFileSync(join(here, 'page-bones-extract.js'), 'utf8');

/** The theme each look is measured in. */
export const LOOKS = { system: 'system', scene: 'winter', immersive: 'immersive' };
export const SIZES = { phone: [390, 844], tablet: [820, 1100], desktop: [1280, 800], wide: [1680, 1000] };

/** Notes the box each placeholder is drawn in, before its page replaces it. */
function watchPlaceholder() {
  const note = () => {
    const el = document.querySelector('[data-startup-skeleton]');
    if (!el || !el.parentElement || (window.__bonesAnchor && window.__bonesAnchor.parent === el.parentElement)) return;
    const { left, right, top, width } = el.getBoundingClientRect();
    window.__bonesAnchor = { parent: el.parentElement, rect: { left, right, top, width }, beside: [...el.parentElement.children].filter((c) => c !== el) };
  };
  new MutationObserver(note).observe(document, { childList: true, subtree: true });
}

const LOADING = '[data-skeleton], .theme-skeleton, .animate-pulse, .animate-spin, [data-dehub-loader], [data-copy-gate="hold"], [data-page-bones]';

/** Opens one page and returns its entry, or null when nothing could be read. */
export async function measurePage(page, key, path, { base, height }) {
  await page.goto(base + path, { waitUntil: 'domcontentloaded', timeout: 45000 });
  const cached = key in CACHED;
  await page.waitForFunction((k) => (k ? document.querySelector(`[data-cached-page="${k}"]`) : window.__bonesAnchor), cached ? key : null, { timeout: 30000 });
  // Settled: no loader or placeholder left on the first screen, then a quiet moment.
  await page.waitForFunction(([k, loading]) => {
    const root = k ? document.querySelector(`[data-cached-page="${k}"]`) : window.__bonesAnchor.parent;
    return root && root.getBoundingClientRect().height > 200
      && ![...root.querySelectorAll(loading)].some((el) => { const r = el.getBoundingClientRect(); return r.width > 0 && r.top < innerHeight; });
  }, [cached ? key : null, LOADING], { timeout: 15000 }).catch(() => undefined);
  await page.waitForTimeout(2500);
  const bones = await page.evaluate(`(${extract})(${JSON.stringify(key)}, ${Math.round(height * 1.1)})`);
  if (!bones || bones.bones.length < 2) return null;
  return [bones.w, bones.h, bones.pill ? 1 : 0, bones.bones.map((b) => b.join(',')).join(';')];
}

/** Everything a context needs before its first page opens. */
export async function prepareContext(context, theme) {
  await context.addInitScript(watchPlaceholder);
  await context.addInitScript((choice) => {
    // The first-visit welcome card would cover the page being measured.
    try {
      localStorage.setItem('dehub.welcome.dismissed', '1');
      // Without a default of its own a first visit opens on Winter Drops, whatever theme is saved (src/lib/default-theme.ts).
      localStorage.setItem('dehub.defaultTheme', choice === 'winter' ? 'winter' : 'system');
      localStorage.setItem('dehub.winterNotice', '1');
      localStorage.setItem('dehub.theme', choice);
    } catch { /* private mode */ }
  }, theme);
}

export function saveBones(file, entries) {
  const path = join(OUT, `${file}.json`);
  const all = { ...(existsSync(path) ? JSON.parse(readFileSync(path, 'utf8')) : {}), ...entries };
  mkdirSync(OUT, { recursive: true });
  const sorted = Object.fromEntries(Object.keys(all).sort().map((k) => [k, all[k]]));
  writeFileSync(path, `{\n${Object.entries(sorted).map(([k, v]) => `${JSON.stringify(k)}:${JSON.stringify(v)}`).join(',\n')}\n}\n`);
}

async function main() {
  const arg = (name) => { const i = process.argv.indexOf(`--${name}`); return i > 0 ? process.argv[i + 1] : undefined; };
  const { createRequire } = await import('node:module');
  // Playwright is not a dependency of the site: use the machine's own install.
  const { chromium } = createRequire(import.meta.url)('playwright');
  const base = (arg('base') || 'https://riftn.com').replace(/\/$/, '');
  const only = arg('only')?.split(',');
  const look = arg('look') || 'system';
  const storage = arg('storage');
  const pages = Object.entries({ ...CACHED, ...ROUTES }).filter(([key]) => (!only || only.includes(key)) && (!storage || SIGNED_IN.includes(key)));
  const browser = await chromium.launch();
  for (const [size, [width, height]] of Object.entries(SIZES)) {
    if (arg('size') && arg('size') !== size) continue;
    const queue = [...pages];
    const entries = {};
    await Promise.all(Array.from({ length: 4 }, async () => {
      const context = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 1, serviceWorkers: 'block', storageState: storage });
      await prepareContext(context, LOOKS[look]);
      const page = await context.newPage();
      for (let next = queue.shift(); next; next = queue.shift()) {
        const [key, path] = next;
        try {
          const entry = await measurePage(page, key, path, { base, height });
          if (entry) entries[storage ? `${key}@in` : key] = entry;
          console.log(`${size} ${key}: ${entry ? `${entry[3].split(';').length} shapes` : 'nothing measured'}`);
        } catch (error) {
          console.warn(`${size} ${key}: ${String(error).split('\n')[0]}`);
        }
      }
      await context.close();
    }));
    saveBones(look === 'system' ? size : `${look}-${size}`, entries);
  }
  await browser.close();
}

if (process.argv[1] === fileURLToPath(import.meta.url)) await main();
