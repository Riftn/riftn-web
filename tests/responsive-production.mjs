import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { mkdir, writeFile } from 'node:fs/promises';

const require = createRequire(`${process.env.PERFORMANCE_BROWSER_ROOT}/package.json`);
const { chromium } = require('playwright');
const browser = await chromium.launch();
const origin = 'https://riftn.com';
const report = { runs: [], errors: [] };

async function audit() {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, locale: 'en-GB' });
  const version = async () => (await (await page.request.get(origin + '/version.json')).json()).id;
  report.revision = await version();
  if (process.env.DEPLOYED_SHA && !process.env.DEPLOYED_SHA.startsWith(report.revision)) {
    console.log('A newer deployment has replaced this revision.');
    report.superseded = true;
    return;
  }
  page.on('pageerror', error => report.errors.push(error.message));
  const rail = page.locator('[data-desktop-left-rail]');
  const selected = page.locator('[data-trending-sort] [aria-selected=true]');
  const indicatorAligned = () => page.waitForFunction(() => {
    const rail = document.querySelector('[data-desktop-left-rail]');
    const active = rail?.querySelector('[aria-current=page]')?.getBoundingClientRect();
    const indicator = rail?.querySelector('[data-sidebar-active-indicator]')?.getBoundingClientRect();
    return active?.width && indicator?.width && Math.abs(active.y - indicator.y) < 3
      && Math.abs(active.width - indicator.width) < 3;
  }, null, { timeout: 10000 });
  await page.goto(origin + '/app/explore', { waitUntil: 'domcontentloaded' });
  const sort = page.locator('[data-trending-sort] [role=tab]').nth(1);
  await sort.click({ timeout: 45000 });
  const choice = await sort.innerText();
  await indicatorAligned();
  await page.waitForTimeout(2500);
  // Include the settling frames so deferring a slow commit cannot hide it.
  for (const [from, to] of [[1440, 1130], [1130, 710], [710, 1130], [1130, 710], [710, 1130], [1130, 1440]]) {
    await page.evaluate(() => {
      const gaps = [];
      let last = performance.now();
      let id;
      function tick() {
        const now = performance.now();
        gaps.push(Math.round(now - last));
        last = now;
        id = requestAnimationFrame(tick);
      }
      id = requestAnimationFrame(tick);
      window.finishDrag = () => { cancelAnimationFrame(id); return gaps; };
    });
    const start = Date.now();
    for (let step = 1; step <= 25; step++) {
      await page.setViewportSize({ width: Math.round(from + (to - from) * step / 25), height: 900 });
      await page.waitForTimeout(Math.max(0, start + step * 40 - Date.now()));
    }
    await page.waitForTimeout(1200);
    const run = await page.evaluate(() => {
      const gaps = window.finishDrag();
      return { peak: Math.max(0, ...gaps), frames: gaps.length, stalls: gaps.filter(ms => ms > 50),
        overflow: Math.max(0, document.documentElement.scrollWidth - innerWidth) };
    });
    report.runs.push({ from, to, ...run });
    assert.ok(run.frames > 0, 'Missing animation frames');
    assert.equal(run.overflow, 0, 'Page overflowed the viewport');
    assert.equal(await selected.innerText(), choice, 'Resizing reset the Explore sort');
    if (to >= 1024) await indicatorAligned();
  }
  for (const path of ['/app', '/app/explore']) {
    await rail.locator(`a[href="${path}"]`).first().click();
    await page.waitForURL(origin + path);
    await rail.locator(`a[href="${path}"][aria-current=page]`).waitFor({ state: 'visible' });
    await indicatorAligned();
  }
  await selected.waitFor({ state: 'visible' });
  assert.equal(await selected.innerText(), choice, 'Cached Explore lost its selection');
  // Comments render inside the card on desktop and in a portal on phones.
  // Wait for the new surface before checking the tab, not the outgoing tree.
  await page.locator('[data-trending-sort] [role=tab]').first().click();
  const card = page.locator('[data-explore-trending-videos] [data-video-card]').first();
  await card.getByRole('button', { name: 'Comment', exact: true }).first().click();
  const quotes = page.getByRole('tab', { name: 'Quotes', exact: true });
  await quotes.click();
  for (const width of [740, 1440, 740, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    const surface = width === 740 ? 'html[data-comments-split-open] [data-comments-wrapper]' : '[data-comments-inline]';
    const current = page.locator(surface).getByRole('tab', { name: 'Quotes', exact: true });
    await current.waitFor({ state: 'visible' });
    assert.equal(await current.getAttribute('aria-selected'), 'true', 'Comments lost the Quotes tab');
  }
  await page.getByRole('button', { name: 'Close comments', exact: true }).click();
  report.commentsRetained = true;
  report.sidebarWidths = [];
  for (const name of ['Toggle sidebar', 'Expand sidebar']) {
    await rail.getByRole('button', { name, exact: true }).click();
    await indicatorAligned();
    report.sidebarWidths.push(await rail.evaluate(el => el.offsetWidth));
  }
  assert.ok(report.sidebarWidths[0] < report.sidebarWidths[1], 'Sidebar did not collapse and expand');
  assert.equal(await version(), report.revision, 'Production changed during the test');
  const peaks = report.runs.filter(r => Math.min(r.from, r.to) === 710).map(r => r.peak).sort((a,b) => a-b);
  report.medianPeak = (peaks[1] + peaks[2]) / 2;
  if (report.runs.some(run => run.peak > 50)) console.warn('::warning::Resize frame gaps exceeded 50 ms. See responsive.json.');
  assert.ok(report.medianPeak < 300, 'Repeated severe stalls when switching layouts');
  assert.ok(!report.errors.some(message => /Maximum update depth|ResizeObserver loop|Minified React error/i.test(message)),
    'Render or resize loop detected');
}

async function winterAudit() {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, locale: 'en-GB' });
  console.log('Winter revision', (await (await page.request.get(origin + '/version.json')).json()).id);
  await page.goto(origin + '/app', { waitUntil: 'domcontentloaded' });
  await page.getByRole('button', { name: /^View .+'s profile$/ }).first().waitFor({ timeout: 45000 });
  // The guest session resets stored appearance at startup. Use the same
  // theme setter as the picker once the public feed has mounted.
  await page.locator('[data-feed-item]').first().evaluate(post => {
    const key = Object.keys(post).find(name => name.startsWith('__reactFiber$'));
    for (let node = post[key]; node; node = node.return) {
      const appearance = node.memoizedProps?.value;
      if (typeof appearance?.setTheme === 'function' && typeof appearance.themeChoice === 'string') {
        appearance.setTheme('winter');
        return;
      }
    }
    throw new Error('Missing theme provider on the public feed');
  });
  await page.locator('html[data-theme=winter] [data-winter-sky]').waitFor({ timeout: 10000 });
  await page.waitForTimeout(2500);
  report.winterSky = await page.locator('html[data-theme=winter] [data-winter-sky]').isVisible();
  const capture = async name => {
    await page.screenshot({ path: 'performance-results/winter-' + name + '.jpg', quality: 90 });
    const data = await page.evaluate(() => {
      const sample = el => {
        const s = getComputedStyle(el);
        return [s.backgroundColor, s.backgroundImage, s.boxShadow, s.borderWidth, s.borderRadius, s.backdropFilter, s.opacity];
      };
      const visible = selector => [...document.querySelectorAll(selector)].filter(el => {
        const r = el.getBoundingClientRect();
        return r.width > 100 && r.height > 15 && r.bottom > 0 && r.top < innerHeight;
      }).slice(0, 5).map(sample);
      const ref = document.createElement('div');
      ref.style.cssText = 'background:transparent;border:0;border-radius:16px;box-shadow:inset 0 0 0 1px rgb(255 255 255 / .2),inset 0 1.5px 0 rgb(255 255 255 / .36);backdrop-filter:blur(5px) saturate(120%)';
      document.body.append(ref);
      const reference = sample(ref);
      ref.remove();
      const posts = visible('[data-feed-item], [data-feed-list-item]');
      const panels = visible('[data-side-panel]:not([data-sidebar-glass-surface]):not([data-search-bento])');
      const matches = items => items.length > 0 && items.every(p => JSON.stringify(p) === JSON.stringify(reference));
      return { theme: document.documentElement.dataset.theme, reference, posts, panels,
        matches: matches(posts) && matches(panels),
        nav: visible('[data-feed-nav], [data-kit-island], [data-feed-island-surface]'),
        layers: [...document.querySelectorAll('[data-nav-glass-backdrop]')].filter(el => el.offsetWidth > 100)
          .slice(0, 5).map(el => [null, '::before', '::after'].map(pseudo => {
            const s = getComputedStyle(el, pseudo);
            return [s.backgroundColor, s.getPropertyValue('--nav-glass-base'), s.opacity];
          })),
        menu: visible('[data-vaul-drawer][data-menu-frost]') };
    });
    console.log('Winter ' + name, JSON.stringify(data));
    return data;
  };
  report.originalGlass = [(await capture('desktop')).matches];
  await page.mouse.move(700, 600);
  await page.mouse.wheel(0, 520);
  await page.waitForTimeout(1500);
  report.originalGlass.push((await capture('scrolled')).matches);
  await page.mouse.wheel(0, -800);
  await page.waitForTimeout(700);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForTimeout(1800);
  const phone = await capture('phone');
  report.mobileNav = phone.layers.some(layer => layer.some(([color]) => color === 'rgb(22, 52, 77)'));
  const menu = page.getByRole('button', { name: 'Toggle menu', exact: true }).first();
  if (await menu.isVisible()) {
    await menu.click();
    await page.waitForTimeout(1800);
    await capture('drawer');
  }
  await page.close();
}

try {
  await mkdir('performance-results', { recursive: true });
  await winterAudit();
  await audit();
  assert.deepEqual(report.originalGlass, [true, true], 'Compare Winter posts and panels with original glass');
  assert.ok(report.winterSky, 'Winter sky visible after choosing the theme');
  assert.ok(report.mobileNav, 'Winter navigation has an opaque backing');
} finally {
  console.log(JSON.stringify(report));
  await mkdir('performance-results', { recursive: true });
  await writeFile('performance-results/responsive.json', JSON.stringify(report, null, 2));
  await browser.close();
}
