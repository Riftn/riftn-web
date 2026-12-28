import { isHomeFeedRequest } from './home-feed-request.mjs';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { mkdir, writeFile } from 'node:fs/promises';

const require = createRequire(`${process.env.PERFORMANCE_BROWSER_ROOT}/package.json`);
const { chromium } = require('playwright');
const browser = await chromium.launch();
const origin = 'https://riftn.com';
const report = { runs: [], errors: [] };

async function auditPhoneWelcome(path = '/') {
  const phone = await browser.newPage({
    viewport: { width: 412, height: 823 }, isMobile: true, hasTouch: true, locale: 'en-GB',
  });
  const requests = [];
  if (path === '/') report.phoneFeedRequests = requests;
  else report.localizedPhoneFeedRequests = requests;
  let phase = 'welcome';
  phone.on('request', request => {
    if (isHomeFeedRequest(request)) requests.push(phase);
  });
  try {
    await phone.goto(origin + path, { waitUntil: 'domcontentloaded' });
    const pending = phone.locator('[data-welcome-posts-pending]');
    await pending.waitFor({ state: 'attached' });
    await phone.waitForTimeout(3500);
    assert.deepEqual(requests, [], 'Offscreen phone posts started before interaction');
    phase = 'dismiss';
    await Promise.all([
      phone.waitForRequest(isHomeFeedRequest),
      (path === '/' ? phone.getByRole('button', { name: 'Dismiss welcome', exact: true })
        : phone.locator('button[data-dismiss-welcome]:visible')).first().tap(),
    ]);
    await pending.waitFor({ state: 'detached' });
    assert.ok(requests.includes('dismiss'), 'Phone feed did not start after dismissal');
  } finally {
    await phone.close();
  }
}

// A new context gives Home a real first visit, independent of Explore's cache.
async function auditWelcome() {
  const home = await browser.newPage({ viewport: { width: 1440, height: 900 }, locale: 'en-GB' });
  const welcome = report.welcome = { errors: [], feedRequests: [] };
  let phase = 'covered';
  home.on('pageerror', error => welcome.errors.push(error.message));
  home.on('request', request => {
    if (isHomeFeedRequest(request)) welcome.feedRequests.push(phase);
  });
  await home.addInitScript(() => {
    window.placeholderStarts = 0;
    window.addEventListener('animationstart', event => {
      if (event.target.matches?.('.bskel-wash,.home-skeleton-block')) window.placeholderStarts++;
    }, true);
    window.startupTasks = [];
    new PerformanceObserver(list => {
      for (const { startTime, duration } of list.getEntries()) window.startupTasks.push({ startTime, duration });
    }).observe({ type: 'longtask', buffered: true });
  });
  try {
    await home.goto(origin + '/', { waitUntil: 'domcontentloaded' });
    await home.locator('[data-desktop-left-rail] a').first().waitFor({ state: 'visible', timeout: 45000 });
    const dismiss = home.getByRole('button', { name: 'Dismiss welcome', exact: true }).first();
    await dismiss.waitFor({ state: 'visible' });
    // Include the first animation frames and delayed work after mount.
    await home.waitForTimeout(1700);
    welcome.before = await home.evaluate(() => {
      const paint = performance.getEntriesByName('first-contentful-paint')[0]?.startTime;
      const tasks = window.startupTasks;
      const blocking = tasks.reduce((total, { startTime, duration }) =>
        total + Math.max(0, duration - Math.max(0, paint - startTime) - 50), 0);
      return {
        cover: document.documentElement.dataset.feedLoading,
        cards: document.querySelectorAll('[data-feed-pull-content] [data-home-skeleton-card]').length,
        placeholderStarts: window.placeholderStarts,
        firstPaintMs: Math.round(paint), observedBlockingMs: Math.round(blocking), tasks,
      };
    });
    assert.equal(welcome.before.cover, 'on', 'Missing desktop welcome cover');
    assert.ok(welcome.before.cards > 0 && welcome.before.cards <= 3, 'Unexpected covered feed size');
    assert.equal(welcome.before.placeholderStarts, 0, 'Placeholders animated behind the welcome cover');
    assert.ok(Number.isFinite(welcome.before.firstPaintMs), 'Missing first contentful paint');
    // Actual elapsed times depend on the host. This is a diagnostic window,
    // separate from Lighthouse's simulated blocking time.
    if (welcome.before.observedBlockingMs > 100) {
      console.warn('::warning::Desktop Home exceeded 100 ms of observed blocking after first paint. See responsive.json.');
    }
    phase = 'dismiss';
    await dismiss.click();
    const author = home.getByRole('button', { name: /^View .+'s profile$/ }).first();
    await author.waitFor({ state: 'visible', timeout: 60000 });
    await home.waitForFunction(() => !document.documentElement.hasAttribute('data-feed-loading'));
    assert.equal(welcome.feedRequests[0], 'dismiss', 'HomeFeed should first load on welcome dismissal');
    phase = 'return';
    await home.reload({ waitUntil: 'domcontentloaded' });
    await author.waitFor({ state: 'visible', timeout: 60000 });
    welcome.returnVisible = true;
    assert.deepEqual(welcome.errors, []);
  } finally {
    await home.close();
  }
}

async function audit() {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, locale: 'en-GB' });
  const version = async () => (await (await page.request.get(origin + '/version.json')).json()).id;
  report.revision = await version();
  if (process.env.DEPLOYED_SHA && !process.env.DEPLOYED_SHA.startsWith(report.revision)) {
    throw new Error('Production changed before this release could be verified');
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
  // Tall videos keep their comments beside the picture on desktop, with Quotes
  // as a button there. Other cards start with tabs and switch to a split header.
  const cards = page.locator('[data-explore-trending-videos] [data-video-card]');
  await cards.first().waitFor({ state: 'visible' });
  const tabbed = cards.filter({ hasNot: page.locator('[data-watch-discussion]') });
  if (await tabbed.count()) {
    const card = tabbed.first();
    await card.getByRole('button', { name: 'Comment', exact: true }).first().click();
    const quotes = page.getByRole('tab', { name: 'Quotes', exact: true });
    await quotes.click();
    for (const width of [740, 1440, 740, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      const surface = width === 740 ? 'html[data-comments-split-open] [data-comments-wrapper]' : '[data-comments-inline]';
      if (width === 740) {
        const back = page.locator(surface).getByRole('button', { name: 'Back to comments', exact: true });
        await back.waitFor({ state: 'visible' });
        // Reposts uses the same back control. Its visible label identifies the active view.
        assert.equal((await back.innerText()).trim(), 'Quotes', 'Split comments lost the Quotes view');
        continue;
      }
      const current = page.locator(surface).getByRole('tab', { name: 'Quotes', exact: true });
      await current.waitFor({ state: 'visible' });
      assert.equal(await current.getAttribute('aria-selected'), 'true', 'Comments lost the Quotes tab');
    }
    await page.getByRole('button', { name: 'Close comments', exact: true }).click();
  } else {
    const panel = cards.first().locator('[data-watch-discussion]');
    await cards.first().scrollIntoViewIfNeeded();
    await panel.getByRole('button', { name: 'Quotes', exact: true }).click();
    await panel.getByRole('button', { name: 'Back to comments', exact: true }).waitFor({ state: 'visible' });
  }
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
  await auditWelcome();
  await auditPhoneWelcome();
  await auditPhoneWelcome('/?hl=es');
  assert.equal(await version(), report.revision, 'Production changed during the welcome check');
}

let interactionError;
try {
  await audit();
} catch (error) {
  // The speed scores below must still be measured and saved.
  interactionError = error;
  console.error(error);
} finally {
  console.log(JSON.stringify(report));
  await mkdir('performance-results', { recursive: true });
  await writeFile('performance-results/responsive.json', JSON.stringify(report, null, 2));
  await browser.close();
}

// The deployment event supplies its own SHA. Manual interaction diagnostics
// can still run independently of the full release audit.
if (process.env.DEPLOYED_SHA) {
  const { auditRelease } = await import('../src/build/audit-release.mjs');
  await auditRelease(process.env.DEPLOYED_SHA, origin);
}
if (interactionError) throw interactionError;
