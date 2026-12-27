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
      // Preview links apply only to an untouched guest browser.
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
      if (await page.evaluate(() => localStorage.getItem('dehub.defaultTheme') !== 'winter' ||
          localStorage.getItem('dehub.theme') !== null)) {
        throw new Error('Public profile preview changed the guest preference');
      }
    } finally {
      await context.close();
    }
  }
} finally {
  try {
    await fs.writeFile('performance-results/results.json', JSON.stringify(results, null, 2));
    await measureImmersive(profilePath || '/app');
  } finally {
    await browser.close();
  }
}

// Read-only guest pass. Use only public records linked from this deployment.
// Keep URLs with record identifiers out of the report.
async function measureImmersive(profilePath) {
  const origin = 'https://riftn.com';
  const registry = await fs.readFile('src/lib/immersive-destinations.ts', 'utf8');
  const app = await fs.readFile('src/App.tsx', 'utf8');
  const routes = [{ pattern: '/', layout: 'home', standalone: false }];
  for (const [, layout, paths, flags] of registry.matchAll(/\{ layout: '([^']+)',[^\n]*?paths: \[([^\]]+)\]([^}]*)\}/g)) {
    for (const [, pattern] of paths.matchAll(/'([^']+)'/g)) {
      routes.push({ pattern, layout, standalone: flags.includes('standalone: true') });
    }
  }
  if (routes.length !== 1 + [...registry.matchAll(/paths: \[([^\]]+)\]/g)]
      .flatMap(m => m[1].match(/'[^']+'/g)).length || routes.length < 196) throw Error('Incomplete route inventory');
  const context = await browser.newContext({
    viewport: { width: 1440, height: 900 }, locale: 'en-GB', reducedMotion: 'no-preference',
    // No saved device or account preference.
  });
  const page = await context.newPage();
  const version = async () => (await (await context.request.get(origin + '/version.json')).json()).id;
  const revision = await version();
  const normalize = path => path.replace(/^\/app(?=\/|$)/, '').replace(/\/+$/, '') || '/';
  const links = new Set([new URL(profilePath, origin).pathname]);
  const rows = [];
  const failures = [];
  page.on('pageerror', () => failures.push(Date.now()));
  const deadline = Date.now() + 210000;
  const dynamic = r => /[:*]/.test(r.pattern);
  const target = ({ pattern }) => {
    if (pattern === '/') return '/app';
    if (pattern === '/:username') return profilePath === '/app' ? null : new URL(profilePath, origin).pathname;
    if (pattern.includes('*')) return pattern === '*' ? '/missing/route/for-motion-check' : pattern.replace('*', 'missing-motion-page');
    if (!pattern.includes(':')) {
      const nested = app.includes('path="' + pattern.slice(1) + '"');
      return nested && !app.includes('path="' + pattern + '"') ? '/app' + pattern : pattern;
    }
    const parts = pattern.split('/');
    const match = [...links].find(path => {
      const actual = normalize(path).split('/');
      return !routes.some(r => r.pattern === normalize(path)) &&
        actual.length === parts.length && parts.every((p, i) => p.startsWith(':')
        ? /^[\w.-]+$/.test(actual[i]) : p === actual[i]);
    });
    if (match) return match;
    const post = [...links].map(normalize).map(p => p.match(/^\/(?:post|posts|video)\/(\d+)$/)).find(Boolean);
    if (post && pattern.includes(':postId') && !pattern.includes(':commentId')) return pattern.replace(':postId', post[1]);
    return null;
  };
  try {
    // A prior choice must win even when the link explicitly asks for a preview.
    for (const saved of ['system', 'winter']) {
      const returning = await browser.newContext({
        storageState: { cookies: [], origins: [{ origin, localStorage: [
          { name: 'dehub.defaultTheme', value: saved }, { name: 'dehub.theme', value: saved },
        ] }] },
      });
      try {
        const tab = await returning.newPage();
        await tab.goto(origin + '/app?previewTheme=immersive', { waitUntil: 'domcontentloaded' });
        await tab.locator('[data-desktop-left-rail]').first().waitFor({ timeout: 15000 });
        await tab.waitForFunction(() => localStorage.getItem('dehub.theme') === null, null, { timeout: 10000 });
        await tab.waitForTimeout(350);
        if (!await tab.evaluate(value => document.documentElement.dataset.theme === value &&
            localStorage.getItem('dehub.defaultTheme') === value, saved)) throw Error('A preview replaced ' + saved);
      } finally {
        await returning.close();
      }
    }
    await page.goto(origin + '/app?previewTheme=immersive', { waitUntil: 'domcontentloaded' });
    await page.locator('[data-im-guide]').waitFor({ timeout: 15000 });
    const modal = 'dialog[open], [role="dialog"][aria-modal="true"]';
    for (const route of routes.sort((a,b) => Number(dynamic(a)) - Number(dynamic(b)))) {
      const { pattern, layout, standalone } = route;
      const row = { pattern, layout };
      rows.push(row);
      const path = target(route);
      if (!path) { row.status = 'no-public-record'; continue; }
      if (Date.now() > deadline) { row.status = 'time-budget'; continue; }
      const errors = failures.length;
      try {
        // Use the same history listener as Back/Forward. Never click a
        // content action, submit a form or follow an off-site navigation.
        if (await page.locator(modal).first().isVisible()) await page.keyboard.press('Escape');
        await page.evaluate(({ path, origin }) => {
          if (location.origin !== origin || !path.startsWith('/') || path.startsWith('//')) throw Error('Invalid origin');
          const state = { idx: (history.state?.idx ?? 0) + 1, key: crypto.randomUUID(), usr: null };
          history.pushState(state, '', path + '?previewTheme=immersive');
          dispatchEvent(new PopStateEvent('popstate', { state }));
        }, { path, origin });
        await page.waitForFunction(({ standalone, layout, path }) => {
          if (location.pathname !== path || document.querySelector('[data-auth-gate]:not([aria-busy])')?.offsetWidth) return true;
          const root = document.documentElement;
          const shell = document.querySelector('[data-immersive-desktop]');
          if (root.dataset.theme !== 'immersive') return false;
          if (standalone) return root.dataset.imStandalone === layout;
          return shell && (layout === 'home' || shell.dataset.imLayout === layout);
        }, { standalone, layout, path }, { timeout: 1800 });
        await page.waitForTimeout(140);
        if (normalize(new URL(page.url()).pathname) !== normalize(path)) { row.status = 'redirect'; continue; }
        if (await page.locator('[data-auth-gate]:visible').count()) { row.status = 'sign-in'; continue; }
        if (!(await page.locator('html[data-theme="immersive"]').count())) { row.status = 'preview-unavailable'; continue; }
        const found = await page.evaluate(() => Array.from(document.links)
          .filter(a => a.origin === location.origin && a.getClientRects().length)
          .map(a => a.pathname).slice(0, 250));
        for (const href of found) links.add(href);
        const kind = !standalone ? 'guide' : await page.locator('[data-docs-header]:visible').count() ? 'docs' : 'return';
        const control = page.locator({
          guide: '[data-immersive-header] button[aria-label="Toggle sidebar"][aria-expanded]:visible',
          docs: '[data-docs-header] button[aria-controls="docs-navigation"]:visible',
          return: '[data-im-return]:visible',
        }[kind]).first();
        if (!await control.waitFor({ state: 'visible', timeout: 850 }).then(() => true, () => false)) {
          row.status = 'no-visible-control'; continue;
        }
        row.kind = kind;
        const eligible = await page.evaluate(() => {
          if (document.querySelector('dialog[open], [role="dialog"][aria-modal="true"]')) return 'modal';
          if (/sign in to continue|page not found|something went wrong/i.test(document.body.innerText)) return 'gate-or-error';
          return '';
        });
        if (eligible) { row.status = eligible; continue; }
        row.samples = [];
        for (const open of [true, false]) {
          const reading = await control.evaluate(async (button, { kind, open }) => {
            const panel = kind === 'docs' ? document.querySelector('[data-docs-sidebar]')
              : kind === 'guide' ? document.querySelector('[data-im-guide]') : button;
            const size = () => {
              const r = panel.getBoundingClientRect();
              return Math.round(kind === 'docs' ? r.right : r.width);
            };
            const start = size();
            const t0 = performance.now();
            if (kind === 'return') {
              if (open) button.focus({ preventScroll: true });
              else button.blur();
            } else if (kind === 'docs' && !open) {
              window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
            } else button.click();
            let last = t0, gap = 0;
            const positions = [start];
            do {
              await new Promise(resolve => requestAnimationFrame(resolve));
              const now = performance.now();
              gap = Math.max(gap, now - last);
              positions.push(size());
              last = now;
            } while (last - t0 < 290);
            const end = positions.at(-1);
            const direction = Math.sign(end - start);
            const reversed = positions.some((x,i) => i && (x - positions[i-1]) * direction < -2);
            const intermediate = positions.some(x => x > Math.min(start,end) && x < Math.max(start,end));
            return { start, end, gap: Math.round(gap), intermediate, reversed,
              attached: panel.isConnected, overflow: document.documentElement.scrollWidth > innerWidth + 1 };
          }, { kind, open }, { timeout: 1800 });
          row.samples.push(reading);
        }
        const [out, back] = row.samples;
        const valid = row.samples.every(x => x.attached && x.intermediate && !x.reversed && !x.overflow)
          && Math.abs(out.start - back.end) <= 1 && Math.abs(out.end - back.start) <= 1
          && (kind !== 'guide' || [out.start,out.end].sort((a,b) => a-b).join() === '72,240');
        row.status = normalize(new URL(page.url()).pathname) !== normalize(path) ? 'redirect'
          : failures.length !== errors ? 'page-error' : !valid ? 'geometry'
          : Math.max(out.gap, back.gap) > 50 ? 'frame-gap' : 'measured';
      } catch {
        row.status = 'unavailable';
      }
    }
    if (revision !== await version()) throw Error('Production changed during motion audit');
    if (await page.evaluate(() => localStorage.getItem('dehub.defaultTheme') !== 'winter' ||
        localStorage.getItem('dehub.theme') !== null)) throw Error('Preview changed guest preferences');
    if (!rows.some(r => r.samples?.length === 2)) throw Error('No Immersive transitions captured');
  } finally {
    await fs.writeFile('performance-results/immersive.json', JSON.stringify({ revision, rows }, null, 2));
    for (const row of rows) console.log('IM-MOTION', JSON.stringify(row));
    await context.close();
  }
  if (rows.some(r => ['geometry', 'page-error'].includes(r.status))) throw Error('Review Immersive geometry or runtime errors');
}
