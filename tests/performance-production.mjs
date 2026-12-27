import { createRequire } from 'node:module';
import fs from 'node:fs/promises';

const require = createRequire(`${process.env.PERFORMANCE_BROWSER_ROOT}/package.json`);
const { chromium } = require('playwright');
const browser = await chromium.launch();
await fs.mkdir('performance-results', { recursive: true });
const results = [];
let profilePath;
try {
  for (const device of ['desktop', 'phone']) {
    const context = await browser.newContext({
      viewport: device === 'phone' ? { width: 393, height: 852 } : { width: 1440, height: 900 },
      isMobile: device === 'phone', hasTouch: device === 'phone',
    });
    const page = await context.newPage();
    const cdp = await context.newCDPSession(page);
    if (device === 'phone') await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
    await page.addInitScript(() => {
      window.audit = { longTasks: [], lcp: [], shifts: [] };
      for (const [type, field] of [['longtask', 'longTasks'], ['largest-contentful-paint', 'lcp'], ['layout-shift', 'shifts']]) {
        new PerformanceObserver(list => window.audit[field].push(...list.getEntries().map(e => ({
          startTime: e.startTime, duration: e.duration, value: e.value,
          hadRecentInput: e.hadRecentInput,
        })))).observe({ type, buffered: true });
      }
      performance.setResourceTimingBufferSize(3000);
    });
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    for (const visit of ['cold', 'warm']) {
      const version = await (await context.request.get('https://riftn.com/version.json')).json();
      const started = Date.now();
      await page.goto('https://riftn.com/app', { waitUntil: 'domcontentloaded' });
      // The avatar opens the current Moment when one is available. The
      // creator's handle always targets their profile, including on mobile.
      const author = page.locator('button[data-opens-page]:enabled:visible').filter({ hasText: /^@\S+$/ }).first();
      await author.waitFor({ state: 'visible', timeout: 60000 });
      const feedVisibleMs = Date.now() - started;
      await page.waitForTimeout(4000);
      const load = await page.evaluate(() => ({
        navigation: performance.getEntriesByType('navigation')[0].toJSON(),
        paint: performance.getEntriesByType('paint').map(e => e.toJSON()),
        ...window.audit,
        resources: performance.getEntriesByType('resource').map(e => ({
          name: e.name.split('?')[0], startTime: e.startTime, duration: e.duration,
          transferSize: e.transferSize, decodedBodySize: e.decodedBodySize, initiatorType: e.initiatorType,
        })),
        nodes: document.querySelectorAll('*').length,
        localeRequests: performance.getEntriesByName('locale-pack-request').map(e => ({ startTime: e.startTime, ...e.detail })),
      }));
      // Sample frames while real wheel/touch gestures move the production feed.
      await page.evaluate(() => {
        window.audit.frames = [];
        window.audit.sampling = true;
        let last = performance.now();
        const frame = now => {
          window.audit.frames.push(now - last); last = now;
          if (window.audit.sampling) requestAnimationFrame(frame);
        };
        requestAnimationFrame(frame);
      });
      const scrollStarted = await page.evaluate(() => performance.now());
      await cdp.send('Profiler.enable');
      await cdp.send('Profiler.start');
      const timeline = [];
      cdp.on('Tracing.dataCollected', ({ value }) => timeline.push(...value));
      const categories = 'devtools.timeline,v8.execute' + (process.env.PERFORMANCE_INVALIDATIONS === '1' ? ',disabled-by-default-devtools.timeline.invalidationTracking' : '');
      await cdp.send('Tracing.start', { categories, transferMode: 'ReportEvents' });
      for (let i = 0; i < 12; i++) {
        if (device === 'phone') {
          await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: 190, y: 650 }] });
          for (let step = 1; step <= 8; step++) {
            await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: 190, y: 650 - step * 55 }] });
            await page.waitForTimeout(25);
          }
          await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
        } else {
          await page.mouse.move(720, 650);
          await page.mouse.wheel(0, 550);
        }
        await page.waitForTimeout(150);
      }
      const scroll = await page.evaluate(start => {
        window.audit.sampling = false;
        const frames = window.audit.frames.slice().sort((a, b) => a - b);
        return {
          top: Math.max(window.scrollY, document.body.scrollTop, document.documentElement.scrollTop),
          p95FrameMs: frames[Math.floor(frames.length * .95)], maxFrameMs: frames.at(-1),
          framesOver50ms: frames.filter(x => x > 50).length, frames: frames.length,
          longTasks: window.audit.longTasks.filter(x => x.startTime >= start),
          nodes: document.querySelectorAll('*').length,
        };
      }, scrollStarted);
      const { profile } = await cdp.send('Profiler.stop');
      const traced = new Promise(resolve => cdp.once('Tracing.tracingComplete', resolve));
      await cdp.send('Tracing.end');
      await traced;
      cdp.removeAllListeners('Tracing.dataCollected');
      await fs.writeFile(`performance-results/${device}-${visit}.cpuprofile`, JSON.stringify(profile));
      await fs.writeFile(`performance-results/${device}-${visit}-timeline.json`, JSON.stringify(timeline));
      await page.screenshot({ path: `performance-results/${device}-${visit}-scroll.png` });
      // Scrolling as a guest can open the dismissible sign-in sheet. Wait
      // for its exit before timing navigation, including the phone layout.
      const login = page.locator('[data-login-modal]:visible').first();
      if (await login.isVisible()) {
        await page.keyboard.press('Escape');
        await login.waitFor({ state: 'hidden', timeout: 5000 });
      }
      await page.evaluate(() => { window.scrollTo(0, 0); document.body.scrollTop = 0; });
      // A concurrent production release can announce itself over the first
      // author's button. Dismiss the notice as a reader would before navigating.
      const closeToast = page.getByRole('button', { name: 'Close toast', exact: true });
      for (const toast of await closeToast.all()) if (await toast.isVisible()) await toast.click();
      const navigationStarted = Date.now();
      await author.click();
      try {
        await page.waitForURL(url => url.pathname !== '/app');
      } catch (error) {
        await page.screenshot({ path: `performance-results/${device}-${visit}-profile-navigation.png` });
        throw error;
      }
      await page.locator('[data-swipe-back]').filter({ visible: true }).first().waitFor({ timeout: 30000 });
      const profileShellMs = Date.now() - navigationStarted;
      const visited = new URL(page.url());
      if (!profilePath && visited.origin === 'https://riftn.com' && /^\/[\w.-]+\/?$/.test(visited.pathname)) {
        await page.locator('[data-profile-header]:visible').first().waitFor({ timeout: 25000 });
        visited.searchParams.set('app', '1');
        profilePath = visited.pathname + visited.search;
      }
      const backStarted = Date.now();
      await page.goBack();
      await author.waitFor({ state: 'visible' });
      const backMs = Date.now() - backStarted;
      results.push({ version, device, visit, scrollValid: scroll.top > 100, cpuSlowdown: device === 'phone' ? 4 : 1, feedVisibleMs, profileShellMs, backMs, load, scroll, errors: [...errors] });
      console.log(JSON.stringify({ device, visit, feedVisibleMs, profileShellMs, backMs, scroll }));
    }
    await context.close();
  }

  // Reuse a public author reached in this run. Guest sessions stay separate
  // from measurements above and never need to submit credentials.
  if (!profilePath) throw new Error('No profile route from the production navigation pass');
  for (const theme of ['scroller', 'immersive']) {
    const context = await browser.newContext({
      viewport: { width: 393, height: 852 }, isMobile: true, hasTouch: true, locale: 'en-GB',
      // Start with an explicit System preference. A new guest defaults to Winter.
      storageState: { cookies: [], origins: [{ origin: 'https://riftn.com', localStorage: [
        { name: 'dehub.theme', value: 'system' },
        { name: 'dehub.defaultTheme', value: 'system' },
      ] }] },
    });
    try {
      const page = await context.newPage();
      const header = page.locator('[data-media-profile="' + theme + '"]:visible').first();
      const more = header.locator('[data-profile-expand]');
      const preview = new URL(profilePath, 'https://riftn.com');
      preview.searchParams.set('previewTheme', theme);
      await page.goto(preview.href, { waitUntil: 'domcontentloaded' });
      try {
        await more.waitFor({ timeout: 25000 });
      } catch (error) {
        console.log('Profile entry', await page.evaluate(() => ({
          path: location.pathname, theme: document.documentElement.dataset.theme,
          saved: localStorage.getItem('dehub.theme'), header: !!document.querySelector('[data-profile-header]'),
          media: document.querySelector('[data-media-profile]')?.getAttribute('data-media-profile'),
        })));
        await page.screenshot({ path: 'performance-results/' + theme + '-entry.png' });
        throw error;
      }
      for (const width of [320, 393, 430]) {
        await page.setViewportSize({ width, height: 852 });
        for (const state of ['collapsed', 'expanded', 'closed']) {
          if (state !== 'collapsed') await more.click();
          await page.waitForTimeout(500);
          const box = await header.evaluate(el => {
            const rect = el.getBoundingClientRect();
            const toggle = el.querySelector('[data-profile-expand]');
            const outside = Array.from(el.querySelectorAll('[data-profile-name], [data-profile-counts], [data-profile-avatar], [data-profile-actions] button, [data-profile-expand]'))
              .map(element => element.getBoundingClientRect())
              .some(r => r.width > 0 && (r.left < rect.left - 1 || r.right > rect.right + 1));
            const row = Array.from(document.querySelectorAll('[data-media-tabs] [data-profile-single-row]')).find(item => item.getBoundingClientRect().width > 0);
            const flatTabs = !!row && !row.hasAttribute('data-page-bento') &&
              !row.querySelector('[data-nav-glass-backdrop]') &&
              getComputedStyle(row).backgroundImage === 'none' && getComputedStyle(row).boxShadow === 'none' &&
              ['::before', '::after'].every(part => getComputedStyle(row, part).content === 'none');
            return { outside, flatTabs, expanded: toggle.getAttribute('aria-expanded'), target: toggle.getBoundingClientRect().height,
              cover: !!el.querySelector('[data-profile-cover]'), overflow: document.documentElement.scrollWidth - innerWidth };
          });
          console.log(JSON.stringify({ theme, width, state, ...box }));
          await page.screenshot({ path: 'performance-results/' + theme + '-' + width + '-' + state + '.png' });
          if (!box.flatTabs || box.outside || box.overflow > 1 || box.expanded !== String(state === 'expanded') ||
              box.cover !== (theme === 'immersive' || state === 'expanded') || box.target < 44) {
            throw new Error('Profile geometry failed for ' + theme + ' at ' + width + ' ' + state);
          }
        }
      }
      // Guest hydration clears the account override. The device default must survive.
      if (await page.evaluate(() => localStorage.getItem('dehub.defaultTheme') !== 'system' ||
          (localStorage.getItem('dehub.theme') ?? 'system') !== 'system')) {
        throw new Error('Public profile preview changed the guest preference');
      }
    } finally {
      await context.close();
    }
  }
} finally {
  await fs.writeFile('performance-results/results.json', JSON.stringify(results, null, 2));
  await browser.close();
}
