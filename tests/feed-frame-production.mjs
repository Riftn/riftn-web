import { createRequire } from 'node:module';
import fs from 'node:fs/promises';
import assert from 'node:assert/strict';

const require = createRequire(`${process.env.PERFORMANCE_BROWSER_ROOT}/package.json`);
const { chromium } = require('playwright');
const browser = await chromium.launch();
await fs.mkdir('performance-results', { recursive: true });
const results = [];
try {
  for (const layout of ['desktop', 'grid', 'phone']) {
    const phone = layout === 'phone';
    const context = await browser.newContext({ viewport: phone ? { width: 393, height: 852 } : { width: 1440, height: 900 }, isMobile: phone, hasTouch: phone });
    const page = await context.newPage();
    if (layout === 'grid') await page.addInitScript(() => localStorage.setItem('sidebar-collapsed', 'true'));
    // A cold, delayed bitmap must keep the same frame as its placeholder.
    await page.route(/\/(?:cdn-cgi\/image|images|feed-images)\//, async route => {
      await new Promise(resolve => setTimeout(resolve, 900));
      await route.continue().catch(() => {});
    });
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.addInitScript(() => {
      window.frameAudit = { pictureMismatches: [], shifts: [], corrections: [], seen: [], inspected: 0 };
      let lastMotion = -Infinity;
      let touching = false;
      const motion = () => { lastMotion = performance.now(); };
      for (const event of ['wheel', 'scroll', 'touchmove']) window.addEventListener(event, motion, { passive: true, capture: true });
      window.addEventListener('touchstart', () => { touching = true; motion(); }, { passive: true, capture: true });
      for (const event of ['touchend', 'touchcancel']) window.addEventListener(event, () => { touching = false; motion(); }, { passive: true, capture: true });
      const items = new Map();
      const old = new Map();
      const visibility = new IntersectionObserver(entries => {
        for (const e of entries) {
          const state = items.get(e.target);
          if (state) state.visible = e.isIntersecting;
        }
      }, { rootMargin: '0px 10000px' });
      const sizes = new ResizeObserver(entries => {
        for (const entry of entries) {
          const state = items.get(entry.target);
          if (!state) continue;
          const { width, height } = entry.contentRect;
          if (width < 1 || height < 1) continue;
          const previous = state.size;
          const returning = old.get(state.key);
          const measured = entry.target.getAttribute('data-media-frame-measured');
          const differs = size => size && (Math.abs(size.width - width) > 3 || Math.abs(size.height - height) > 3);
          const record = (before, remount = false) => {
            const active = touching || performance.now() - lastMotion < 500;
            const correction = innerWidth < 768 && !active && measured != null && measured !== before.measured &&
              Math.abs(width / height - Number(measured)) < 0.01;
            const detail = { key: state.key, remount, previous: before, next: { width, height, measured }, active };
            // A phone can correct a fallback after settling. Desktop video
            // frames must hold through late decoding, wheel stops and returns.
            window.frameAudit[correction ? 'corrections' : 'shifts'].push(detail);
          };
          if (state.visible && differs(previous)) record(previous);
          if (!previous && differs(returning)) record(returning, true);
          state.size = { width, height, measured };
          old.set(state.key, state.size);
        }
      });
      const scan = node => {
        if (!(node instanceof Element)) return;
        // A second poster can replace a contained portrait with a full-width
        // crop without changing a single outer rectangle. Check every layer.
        if (node.matches('[data-video-glitch]') || node.querySelector('[data-video-glitch]')) {
          requestAnimationFrame(() => {
            for (const loader of document.querySelectorAll('[data-media-frame-key] [data-video-glitch]')) {
              const frame = loader.closest('[data-media-frame-key]');
              const poster = frame.querySelector('[data-video-picture] > img');
              const player = frame.querySelector('video');
              if (!poster || !player) continue;
              const fit = el => [getComputedStyle(el).objectFit, getComputedStyle(el).objectPosition].join(' ');
              const expected = fit(poster);
              for (const layer of loader.querySelectorAll('img')) {
                if (fit(layer) !== expected) window.frameAudit.pictureMismatches.push({
                  key: frame.dataset.mediaFrameKey, expected, actual: fit(layer),
                });
              }
            }
          });
        }
        const frames = [...node.querySelectorAll('[data-media-frame-key]')];
        if (node.matches('[data-media-frame-key]')) frames.push(node);
        for (const el of frames) {
          if (items.has(el)) continue;
          const key = el.getAttribute('data-media-frame-key');
          items.set(el, { key, visible: false });
          if (!window.frameAudit.seen.includes(key)) window.frameAudit.seen.push(key);
          window.frameAudit.inspected++;
          visibility.observe(el); sizes.observe(el);
        }
      };
      new MutationObserver(records => {
        for (const record of records) for (const node of record.addedNodes) scan(node);
        for (const [node] of items) if (!node.isConnected) {
          visibility.unobserve(node); sizes.unobserve(node); items.delete(node);
        }
      }).observe(document, { childList: true, subtree: true });
    });
    const version = await (await context.request.get('https://riftn.com/version.json')).json();
    await page.goto('https://riftn.com/app', { waitUntil: 'domcontentloaded' });
    await page.getByRole('button', { name: /^View .+'s profile$/ }).first().waitFor({ timeout: 60000 });
    await page.waitForTimeout(2500);
    const cdp = await context.newCDPSession(page);
    for (const direction of [1, -1]) for (let i = 0; i < 22; i++) {
      if (phone) {
        const from = direction > 0 ? 650 : 200;
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: 190, y: from }] });
        for (let step = 1; step <= 8; step++) {
          await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: 190, y: from - direction * step * 50 }] });
          await page.waitForTimeout(25);
        }
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      } else {
        await page.mouse.move(700, 600);
        await page.mouse.wheel(0, direction * 500);
      }
      // Include pauses beyond the 500 ms scroll-settled timer.
      await page.waitForTimeout(!phone && i % 4 === 2 ? 950 : 250);
    }
    await page.waitForTimeout(2000);
    const audit = await page.evaluate(() => window.frameAudit);
    const result = { layout, phone, version, ...audit, errors };
    results.push(result);
    console.log(JSON.stringify(result));
    await page.screenshot({ path: `performance-results/frames-${layout}.png` });
    assert.ok(audit.seen.length >= 5, 'The audit did not exercise enough media frames');
    assert.equal(audit.pictureMismatches.length, 0, 'Loading changed the visible crop or alignment');
    assert.equal(audit.shifts.length, 0, 'Media resized during motion or changed without newly measured video dimensions');
    assert.equal(errors.length, 0, 'Production raised page errors');
    if (layout === 'grid') {
      assert.equal(await page.locator('html').getAttribute('data-sidebar-collapsed'), 'true');
      await context.close();
      continue;
    }
    const inspectScrims = target => target.evaluate(() => {
      document.documentElement.dataset.theme = 'system';
      document.documentElement.dataset.systemTone = 'light';
      const oldScope = ':has(> .absolute.inset-0:is([class*="bg-gradient-to-t"], [class*="bg-gradient-to-b"])[class*="from-black"])';
      return {
        unmarked: document.querySelectorAll(`${oldScope}:not([data-media-scrim])`).length,
        colours: Array.from(document.querySelectorAll('[data-media-scrim] .text-white'), el => getComputedStyle(el).color),
      };
    });
    let contrastPage = page;
    let scrims = await inspectScrims(contrastPage);
    assert.equal(scrims.unmarked, 0, 'A picture scrim is missing its explicit colour scope');
    // The current Home results can be entirely captioned below the media.
    // In that case exercise a real overlay in the production Shorts grid.
    if (!scrims.colours.length) {
      // Start a direct visit at the same viewport without the scroll test's
      // image interception, touch state or tab-specific feed history.
      await page.close();
      // The touch pass can exhaust the feed allowance. Leave a quiet minute
      // before the independent contrast visit instead of retrying a 429.
      if (phone) await new Promise(resolve => setTimeout(resolve, 65000));
      contrastPage = await context.newPage();
      contrastPage.on('pageerror', error => errors.push(error.message));
      const failures = [];
      contrastPage.on('response', response => {
        if (response.status() >= 400 && ['xhr', 'fetch'].includes(response.request().resourceType())) {
          failures.push([new URL(response.url()).pathname, response.status(), response.headers()['retry-after']]);
        }
      });
      contrastPage.on('requestfailed', req => {
        if (['xhr', 'fetch'].includes(req.resourceType())) failures.push([new URL(req.url()).pathname, req.failure()?.errorText]);
      });
      await contrastPage.goto('https://riftn.com/shorts?app=1', { waitUntil: 'domcontentloaded' });
      const label = contrastPage.locator('[data-media-scrim] .text-white:visible').filter({ hasText: /\S/ }).first();
      try {
        await label.waitFor({ state: 'visible', timeout: 30000 });
      } catch (error) {
        await contrastPage.screenshot({ path: `performance-results/missing-overlay-${layout}.png` });
        console.log({ layout, path: new URL(contrastPage.url()).pathname, errors, failures: failures.slice(-10),
          tiles: await contrastPage.locator('[data-media-tile]').count(),
          overlays: await contrastPage.locator('[data-media-scrim]').count() });
        throw error;
      }
      scrims = await inspectScrims(contrastPage);
      assert.equal(scrims.unmarked, 0, 'A Shorts scrim is missing its explicit colour scope');
      assert.equal(errors.length, 0, 'Production raised page errors while loading Shorts');
    }
    assert.ok(scrims.colours.length > 0, 'The light-theme check did not exercise overlay text');
    assert.ok(scrims.colours.every(colour => colour === 'rgb(255, 255, 255)'), 'Picture overlay text lost white contrast in System Light');
    console.log({ layout, checkedOverlayLabels: scrims.colours.length });
    await contrastPage.screenshot({ path: `performance-results/scrims-light-${layout}.png` });
    await context.close();
  }
} finally {
  await fs.writeFile('performance-results/frames.json', JSON.stringify(results, null, 2));
  await browser.close();
}
