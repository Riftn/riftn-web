// Offline fixture using the same external Playwright installation as scroll-pill-browser.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';

const require = createRequire(resolve(process.env.BROWSER_DEPS, 'package.json'));
const { chromium } = require('playwright');
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
const read = name => readFile('src/styles/' + name + '.css', 'utf8');
const parts = [...(await read('immersive')).matchAll(/@import '\.\/(.+?)\.css'/g)].map(match => match[1]);
const css = await Promise.all(['page-kit', 'system-light', 'light-overlays', 'light-contrast', 'menu-frost', ...parts].map(read));

css.unshift(await readFile('src/index.css', 'utf8'));

function luminance(rgb) {
  // Composite translucent light menu glass over the darkest possible backdrop.
  const [r, g, b, alpha = 1] = rgb.match(/[\d.]+/g).map(Number);
  const values = [r, g, b].map(n => n * alpha / 255);
  return values.reduce((sum, n, i) => sum + [0.2126, 0.7152, 0.0722][i] *
    (n <= 0.04045 ? n / 12.92 : ((n + 0.055) / 1.055) ** 2.4), 0);
}

try {
  for (const width of [390, 1440]) {
    const page = await browser.newPage({ offline: true, viewport: { width, height: 844 } });
    await page.setContent(`<html data-theme="immersive" data-system-tone="dark">
      <style>${css.join('\n')}</style><body><div id="root"><div id="app-root">
      <div data-immersive-desktop="standard" data-im-layout="list">
        <header data-immersive-header><form><button>Search</button></form><button class="im-action">Create</button></header>
        <nav data-im-guide><a aria-current="page">Home</a><button>Menu</button></nav>
        <main data-main-panel><div data-immersive-page>
          <div data-im-heading><div data-im-tabs>
            <button aria-pressed="false">Library</button><button aria-pressed="true">Recent</button>
          </div></div>
          <div data-keep-dark data-video-controls style="background:black;color:white"><span class="text-white">Video</span></div>
        </div></main>
      </div>
      <div data-media-nav="immersive" data-bottom-nav><nav><a data-nav-active>Home</a><a>Explore</a></nav></div>
      <div data-vaul-drawer data-menu-glass role="dialog">Menu</div>
      </div></div></body></html>`);
    const sample = tone => page.evaluate(tone => {
      document.documentElement.dataset.systemTone = tone;
      const style = selector => getComputedStyle(document.querySelector(selector));
      const pair = selector => [style(selector).color, style(selector).backgroundColor];
      return {
        tabs: [pair('[aria-pressed=false]'), pair('[aria-pressed=true]')],
        desktop: [pair('[data-im-guide] a'), pair('[data-im-guide] button'), pair('form button'), pair('.im-action')],
        header: pair('[data-immersive-header]'),
        nav: [style('[data-nav-active]').color, style('[data-media-nav] nav').backgroundColor],
        inactive: [style('[data-media-nav] a:last-child').color, style('[data-media-nav] nav').backgroundColor],
        menu: pair('[data-menu-glass]'),
        media: [style('[data-video-controls] span').color, style('[data-keep-dark]').backgroundColor],
      };
    }, tone);
    const dark = await sample('dark');
    const light = await sample('light');
    for (const [ink, fill] of [...light.tabs, ...(width > 1000 ? light.desktop : []), light.header, light.nav, light.inactive, light.menu]) {
      const [a, b] = [luminance(ink), luminance(fill)].sort((x, y) => x - y);
      assert.ok((b + 0.05) / (a + 0.05) >= 4.5, width + 'px: ' + ink + ' on ' + fill);
    }
    assert.ok(luminance(light.header[1]) > 0.9);
    assert.ok(luminance(light.tabs[0][1]) > luminance(light.tabs[1][1]));
    assert.deepEqual(light.media, dark.media);
    assert.deepEqual(await sample('dark'), dark);
    await page.close();
  }
} finally {
  await browser.close();
}
