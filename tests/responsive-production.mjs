import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { mkdir, writeFile } from 'node:fs/promises';

const require = createRequire(`${process.env.PERFORMANCE_BROWSER_ROOT}/package.json`);
const { chromium } = require('playwright');
const browser = await chromium.launch();
const origin = 'https://riftn.com';
const report = { runs: [], errors: [] };

// Compare the same cold welcome visit with and without placeholder animation.
// The trial stylesheet exists only in this page's fresh browser context.
async function welcome(trial) {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, locale: 'en-GB' });
  const cdp = await page.context().newCDPSession(page);
  const events = [];
  cdp.on('Tracing.dataCollected', batch => events.push(...batch.value));
  page.on('pageerror', error => report.errors.push(error.message));
  await page.addInitScript(trial => {
    window.starts = {};
    window.addEventListener('animationstart', e => {
      window.starts[e.animationName] = (window.starts[e.animationName] || 0) + 1;
    }, true);
    if (!trial) return;
    const observer = new MutationObserver(() => {
      if (!document.head) return;
      observer.disconnect();
      const style = document.createElement('style');
      style.textContent = '@media (min-width:1024px){html[data-feed-loading="on"] :is(.bskel-wash,.home-skeleton-block){animation:none}}';
      document.head.appendChild(style);
    });
    observer.observe(document, { childList: true, subtree: true });
  }, trial);
  await cdp.send('Performance.enable', { timeDomain: 'threadTicks' });
  const metrics = async () => Object.fromEntries((await cdp.send('Performance.getMetrics')).metrics.map(m => [m.name, m.value]));
  const initial = await metrics();
  await cdp.send('Tracing.start', { categories: 'devtools.timeline,disabled-by-default-devtools.timeline,blink.user_timing,toplevel,blink.animations' });
  await page.goto(origin + '/', { waitUntil: 'domcontentloaded' });
  await page.locator('[data-desktop-left-rail] a').first().waitFor({ state: 'visible', timeout: 45000 });
  await page.waitForTimeout(1700);
  const final = await metrics();
  const cpu = Object.fromEntries(['TaskDuration', 'LayoutDuration', 'RecalcStyleDuration', 'ScriptDuration'].map(k => [k, Math.round(1000 * (final[k] - initial[k]))]));
  const finished = new Promise(resolve => cdp.once('Tracing.tracingComplete', resolve));
  await cdp.send('Tracing.end');
  await finished;
  const result = await page.evaluate(() => ({
    cover: document.documentElement.dataset.feedLoading, starts: window.starts,
    placeholders: document.querySelectorAll('.home-skeleton-block').length,
    animated: document.getAnimations().length, mount: performance.getEntriesByName('home-render-start')[0]?.startTime,
  }));
  const mark = events.find(e => e.name === 'home-render-start');
  assert.ok(mark && result.cover === 'on');
  const main = events.filter(e => e.pid === mark.pid && e.tid === mark.tid && e.dur);
  const tasks = main.filter(e => e.name === 'RunTask' && e.dur > 10000).map(e => {
    const nested = main.filter(s => s.ts >= e.ts && s.ts < e.ts + e.dur);
    const sum = name => Math.round(nested.reduce((n, s) => n + (s.name === name ? s.dur : 0), 0) / 1000);
    return { start: Math.round((e.ts - mark.ts) / 1000), ms: Math.round(e.dur / 1000), cpu: Math.round(e.tdur / 1000),
      style: sum('UpdateLayoutTree'), layout: sum('Layout'), paint: sum('Paint'),
      animationEvents: nested.filter(s => s.name === 'EventDispatch' && s.args?.data?.type === 'animationstart').length };
  });
  await page.close();
  return { trial, ...result, cpu, tasks };
}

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
  report.welcome = [];
  for (const trial of [false, true, true, false, false, true]) report.welcome.push(await welcome(trial));
  assert.equal(await version(), report.revision, 'Production changed during the test');
  const peaks = report.runs.filter(r => Math.min(r.from, r.to) === 710).map(r => r.peak).sort((a,b) => a-b);
  report.medianPeak = (peaks[1] + peaks[2]) / 2;
  if (report.runs.some(run => run.peak > 50)) console.warn('::warning::Resize frame gaps exceeded 50 ms. See responsive.json.');
  assert.ok(report.medianPeak < 300, 'Repeated severe stalls when switching layouts');
  assert.ok(!report.errors.some(message => /Maximum update depth|ResizeObserver loop|Minified React error/i.test(message)),
    'Render or resize loop detected');
}

try {
  await audit();
} finally {
  console.log(JSON.stringify(report));
  await mkdir('performance-results', { recursive: true });
  await writeFile('performance-results/responsive.json', JSON.stringify(report, null, 2));
  await browser.close();
}
