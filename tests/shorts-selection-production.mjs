import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(`${process.env.PERFORMANCE_BROWSER_ROOT}/package.json`);
const { chromium } = require('playwright');
const browser = await chromium.launch();

try {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: 'en-GB' });
  const page = await context.newPage();
  const errors = [];
  const failures = [];
  page.on('response', response => {
    if (response.status() >= 400 && ['xhr', 'fetch'].includes(response.request().resourceType())) {
      failures.push([new URL(response.url()).pathname, response.status(), response.headers()['retry-after']]);
    }
  });
  page.on('requestfailed', req => {
    if (['xhr', 'fetch'].includes(req.resourceType())) failures.push([new URL(req.url()).pathname, req.failure()?.errorText]);
  });
  page.on('pageerror', error => errors.push(error.message));
  const response = await page.goto('https://riftn.com/shorts?app=1', { waitUntil: 'domcontentloaded' });
  assert.ok(response?.ok(), `Shorts navigation returned ${response?.status()}`);

  const videoWithPoster = 'video[poster]:not([poster=""])';
  const tileSelector = '[data-media-tile][data-media-scrim]:not([data-live-short])';
  const tilePoster = videoWithPoster + ', img.object-cover.w-full.h-full[src]:not([src=""])';
  const tiles = page.locator(tileSelector).filter({ has: page.locator(tilePoster) });
  const tile = tiles.nth(2);
  try {
    await tile.waitFor({ state: 'visible', timeout: 30000 });
  } catch (error) {
    console.log({ path: new URL(page.url()).pathname, errors, failures: failures.slice(-10), videos: await tiles.count(),
      tiles: await page.locator('[data-media-tile]').count() });
    await page.screenshot({ path: 'performance-results/missing-shorts-grid.png' });
    throw error;
  }

  function posterPath(url) {
    return new URL(url).pathname.replace(/^\/cdn-cgi\/image\/[^/]+\//, '/')
      .replace(/\.(jpe?g|png|webp)\.w\d+\.webp$/i, '.$1');
  }

  // A live tile can arrive between initial render and the click. Capture
  // the poster on the tile that received the click before React opens it.
  await page.evaluate(({ selector, tileSelector }) => {
    document.addEventListener('click', event => {
      const tiles = Array.from(document.querySelectorAll(tileSelector)).filter(el => el.querySelector(selector));
      const clicked = event.target.closest(tileSelector);
      const path = el => {
        const media = el.querySelector(selector);
        return media.poster || media.currentSrc || media.src;
      };
      if (clicked && tiles.includes(clicked)) {
        window.clickedShort = { index: tiles.indexOf(clicked), expected: path(clicked), first: path(tiles[0]) };
      }
    }, { capture: true, once: true });
  }, { selector: tilePoster, tileSelector });
  await tile.click();
  const { index, expected, first } = await page.evaluate(() => window.clickedShort);
  assert.equal(index, 2, 'the third tile received the click');
  assert.notEqual(posterPath(expected), posterPath(first), 'choose a tile with a distinct poster');

  const viewer = page.locator('[data-shorts-viewer]');
  const activeVideo = viewer.locator('[data-shorts-slide][style*="z-index: 2"]').locator(videoWithPoster);
  await activeVideo.waitFor({ state: 'visible', timeout: 15000 });
  const actual = posterPath(await activeVideo.evaluate(element => element.poster));
  assert.equal(actual, posterPath(expected), 'the first active video must have the tapped tile’s poster');
  console.log(`The third video tile and the active video both use ${actual}.`);
} finally {
  await browser.close();
}
