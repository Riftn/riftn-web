// Films the first load of the site on a slow phone and on a desktop, frame by
// frame, and fails on anything that blinks, flashes or jumps:
//
//  - home: the welcome card is painted from index.html before the app starts.
//    From the first frame it is on screen until the end of the run it must
//    stay on screen (never hidden, faded or swapped out for a frame) and never
//    move by more than a couple of pixels;
//  - every route: once something is on screen the screen is never empty
//    again (the boot skeleton handing over to a placeholder that fades in
//    later left a blank gap);
//  - no raw translation key ("creator.signUp") is ever shown;
//  - with the stylesheet held back, the first screen still paints at once.
//
// Outside requests are blocked so the run is the same every time and only
// tests this branch's own load path (the feed then draws its placeholders).
//
// BASE_URL: the built site (vite build + any static server with SPA fallback).
// BROWSER_DEPS: a folder with playwright installed (CI), else the global one.
// Frames of every run are saved in first-paint-evidence/ for a look by eye.
import { createRequire } from 'node:module';
import { mkdir, rm, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';

const require = createRequire(resolve(process.env.BROWSER_DEPS || process.cwd(), 'package.json'));
const { chromium, devices } = require('playwright');
const base = (process.env.BASE_URL || 'http://127.0.0.1:4173').replace(/\/$/, '');
const output = resolve('first-paint-evidence');
const RUN_MS = 7000;
const JUMP_PX = 3;

const RUNS = [
  { name: 'home-phone', path: '/', phone: true, cpu: 4, intro: true },
  { name: 'home-desktop', path: '/', phone: false, cpu: 2, intro: true },
  // The full stylesheet held back: the first frame must come from the HTML's
  // own inlined rules, and nothing may move or restyle when the sheet lands.
  { name: 'home-phone-slow-css', path: '/', phone: true, cpu: 4, intro: true, cssDelay: 1500 },
  { name: 'explore-phone', path: '/explore', phone: true, cpu: 4 },
  { name: 'leaderboard-phone', path: '/leaderboard', phone: true, cpu: 4 },
  ...[360, 390, 1366].flatMap(width => ['system', 'system-light', 'light', 'winter'].flatMap(theme => [
    { name: `explore-${theme}-${width}`, path: '/explore?q=arcade', phone: width < 600, cpu: 1, width, theme, search: true },
    { name: `boards-${theme}-${width}`, path: '/arcade?view=list', phone: width < 600, cpu: 1, width, theme, boards: true },
  ])),
  ...[360, 390, 1366].map(width => ({
    name: `street-${width}`, path: '/arcade?view=street', phone: width < 600, cpu: 1, width, street: true,
  })),
];

/** Runs in the page: samples every frame from the very first one. */
function sampler() {
  const KEY = /^(?:copy\.c[0-9a-f]{12}|[a-z][a-zA-Z]+\.[a-z][a-zA-Z0-9]*[A-Z][a-zA-Z0-9.]*)$/;
  // minOpacity: the card must be fully there; a pulsing placeholder still counts as painted.
  const shown = (el, minOpacity = 0.99) => {
    if (!el || !el.isConnected) return false;
    const r = el.getBoundingClientRect();
    if (r.width < 1 || r.height < 1 || r.bottom <= 0 || r.top >= innerHeight) return false;
    for (let e = el; e && e !== document.documentElement; e = e.parentElement) {
      const cs = getComputedStyle(e);
      if (cs.display === 'none' || cs.visibility === 'hidden' || +cs.opacity < minOpacity) return false;
    }
    return true;
  };
  const log = (window.__firstPaint = { frames: [], keys: [] });
  let lastKeys = 0;
  const tick = () => {
    const t = Math.round(performance.now());
    const cards = [...document.querySelectorAll('section.dehub-intro')].filter(shown);
    const head = cards[0] && cards[0].querySelector('h1, h2');
    // Anything painted in the main column: page content, a placeholder or the boot skeleton.
    const root = document.getElementById('root');
    let painted = false;
    if (root) {
      for (const el of root.querySelectorAll('main *, .bskel-main *, [data-skeleton-appear] *, section, article, h1, h2')) {
        if (el.children.length) continue;
        if (shown(el, 0.05)) { painted = true; break; }
      }
    }
    const panel = cards[0]?.getBoundingClientRect();
    log.frames.push([t, cards.length, head ? Math.round(head.getBoundingClientRect().top) : null, painted,
      panel?.left ?? null, panel?.right ?? null]);
    if (t - lastKeys > 120 && root) {
      lastKeys = t;
      const walk = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
      for (let n = walk.nextNode(); n; n = walk.nextNode()) {
        const s = n.data.trim();
        if (s.length > 4 && KEY.test(s) && shown(n.parentElement)) log.keys.push([t, s]);
      }
    }
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
}

const failures = [];
await mkdir(output, { recursive: true });
const browser = await chromium.launch();
try {
  for (const run of RUNS) {
    const context = await browser.newContext({
      ...(run.phone ? devices['Moto G4'] : {}),
      viewport: run.phone ? { width: run.width ?? 412, height: run.width === 390 ? 844 : 823 } : { width: 1366, height: 860 },
      deviceScaleFactor: 1,
      serviceWorkers: 'block',
    });
    await context.route(/^https?:\/\/(?!127\.0\.0\.1|localhost)/, (r) => r.abort());
    if (run.cssDelay) {
      await context.route(/\/assets\/index-[^/]+\.css$/, async (r) => { await new Promise((done) => setTimeout(done, run.cssDelay)); await r.continue(); });
    }
    const page = await context.newPage();
    if (run.boards || run.street) {
      // The static host also has an /arcade/ art folder. Only the page request
      // gets the app shell, while the actual artwork still loads from disk.
      await page.route(url => url.origin === base && url.pathname === '/arcade', async route => {
        await route.fulfill({ response: await page.request.get(base + '/index.html') });
      });
      await page.addInitScript(() => localStorage.setItem('riftn.arcade.listings',
        JSON.stringify({ hidden: [], editable: [] })));
      // Local examples exercise population, missing pictures, long names and
      // empty boards. The first run already covered a connection error.
      const people = ['Sky', 'Nova with a very long display name', 'Finch'].map((displayName, i) => ({
        displayName, address: '0x' + String(i + 1).repeat(40), username: 'example' + i,
      }));
      const reply = (route, json) => route.fulfill({ json, headers: {
        'access-control-allow-origin': base, 'access-control-allow-credentials': 'true',
        'access-control-allow-headers': route.request().headers()['access-control-request-headers'] || '*',
        'access-control-allow-methods': 'GET, POST, OPTIONS',
      } });
      await page.route(/\/rest\/v1\/arcade_scores(?:\?|$)/, route => reply(route,
        people.map(({ address }, i) => ({ wallet: address, score: 950 - 50 * i, runs: 1, detail: { progress: 950 - 50 * i } }))));
      await page.route(/\/rest\/v1\/rpc\/chess_ladder(?:\?|$)/, route => reply(route, []));
      await page.route(/\/api\/account_info\/batch(?:\?|$)/, route => reply(route, { result: people }));
    }
    await page.addInitScript(sampler);
    const cdp = await context.newCDPSession(page);
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: run.cpu });
    const shots = [];
    cdp.on('Page.screencastFrame', (f) => {
      shots.push([Math.round(f.metadata.timestamp * 1000), f.data]);
      cdp.send('Page.screencastFrameAck', { sessionId: f.sessionId }).catch(() => {});
    });
    await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 45, everyNthFrame: 1 });
    await page.goto(base + run.path + (run.theme ? '&paintCase=' + run.theme : ''), { waitUntil: 'commit' });
    await page.waitForTimeout(RUN_MS);
    await cdp.send('Page.stopScreencast').catch(() => {});
    const { frames, keys } = await page.evaluate(() => window.__firstPaint);
    if (run.width) {
      const capture = async step => {
        await page.screenshot({ path: resolve(output, `${run.name}-${step}.png`) });
        const layout = await page.evaluate(() => ({
          width: innerWidth, theme: document.documentElement.dataset.theme, tone: document.documentElement.dataset.systemTone,
          overflow: document.documentElement.scrollWidth - innerWidth,
          dialogs: document.querySelectorAll('[role=dialog][data-state=open]').length,
        }));
        console.log(run.name, step, JSON.stringify(layout));
        if (layout.overflow > 1 || layout.dialogs > 1) failures.push(`${run.name} ${step}: ${JSON.stringify(layout)}`);
      };
      try {
        if (run.theme) {
          await page.locator('#pick-look').dispatchEvent('click', {}, { timeout: 5000 });
          await page.waitForTimeout(1400);
          const chosen = await page.locator('[data-paint-ready]').getAttribute('data-paint-ready', { timeout: 3000 });
          if (chosen !== run.theme) failures.push(run.name + ': theme changed to ' + chosen);
        }
        await capture('initial');
        if (run.search) {
          const menu = page.locator('[data-chat-hold-sheet]');
          for (const id of ['compact', 'expanded']) {
            await page.locator('#' + id).dispatchEvent('click', {}, { timeout: 3000 });
            await menu.waitFor({ timeout: 5000 });
            await page.waitForTimeout(420);
            await capture(id);
            const tiles = menu.getByRole('menuitem');
            const boxes = await tiles.evaluateAll(nodes => nodes.map(n => {
              const { top, bottom, height, width } = n.getBoundingClientRect();
              return { top, bottom, height, width };
            }));
            console.log(run.name, id, JSON.stringify(boxes));
            if (id === 'expanded' && (boxes.length !== 5 || boxes.some(b => b.height < 44 || b.width < 44 || b.bottom > page.viewportSize().height - 7 || b.top < 0))) {
              failures.push(run.name + ': action outside the viewport or too small');
            }
            await tiles.first().click({ timeout: 2500 });
            await menu.waitFor({ state: 'hidden', timeout: 3000 });
          }
          await page.locator('a[href="/arcade"]').first().waitFor({ state: 'visible', timeout: 5000 });
          await capture('destinations');
          const sample = async (id, delay) => {
            await page.locator('#case-' + id).dispatchEvent('click', {}, { timeout: 3000 });
            await page.waitForTimeout(delay);
            if (id !== 'reset') await capture(id);
          };
          await sample('share', 650);
          await sample('reset', 400);
          await sample('incoming', 650);
          const preview = page.locator('[data-share-in-preview] .truncate').first();
          if (await preview.count() && !await preview.evaluate(e => e.scrollWidth > e.clientWidth &&
              getComputedStyle(e).textOverflow === 'ellipsis')) failures.push(run.name + ': missing URL ellipsis');
          await sample('reset', 400);
          await sample('saved', 900);
          await sample('unread', 1700);
          await sample('reset', 200);
        }
        if (run.boards || run.street) {
          if (run.street) {
            await page.locator('[data-street-world][data-revealed]').waitFor({ timeout: 30000 });
            await capture('lit');
            await page.locator('[data-street-top] [data-search]').click({ timeout: 4000 });
          }
          const button = page.getByRole('button', { name: /leaderboards?/i }).last();
          await button.scrollIntoViewIfNeeded({ timeout: 8000 });
          await page.waitForTimeout(500);
          if (run.boards) {
            const style = await button.evaluate(el => {
              const s = getComputedStyle(el);
              return [s.backgroundColor, s.backgroundImage, el.getBoundingClientRect().height];
            });
            console.log(run.name, 'button', JSON.stringify(style));
            if ((style[0] === 'rgba(0, 0, 0, 0)' && style[1] === 'none') || style[2] < 44)
              failures.push(run.name + ': missing button surface or short target');
          }
          await capture('shortcut');
          await button.click({ timeout: 4000 });
          await page.waitForTimeout(500);
          await capture('opened');
          const dialog = page.getByRole('dialog').last();
          const game = dialog.locator('button').filter({ hasText: /street slayer|chestard|crownfall/i }).first();
          await game.waitFor({ timeout: 6000 });
          await page.waitForTimeout(450);
          await capture('directory');
          await game.click({ timeout: 3000 });
          await page.waitForTimeout(600);
          await capture('standings');
          if (run.boards) {
            const back = dialog.getByRole('button', { name: /back/i }).first();
            await back.click({ timeout: 3000 });
            await dialog.getByRole('button', { name: /crownfall/i }).first().click({ timeout: 3000 });
            await page.waitForTimeout(550);
            await capture('empty');
          }
          if (run.street) {
            await page.keyboard.press('Escape');
            await page.waitForTimeout(2600);
            await capture('gate');
          }
        }
      } catch (error) {
        await capture('interrupted');
        failures.push(`${run.name}: ${error.message.slice(0, 250)}`);
      }
    }
    await context.close();

    const dir = resolve(output, run.name);
    await rm(dir, { recursive: true, force: true });
    await mkdir(dir, { recursive: true });
    const t0 = shots.length ? shots[0][0] : 0;
    await Promise.all(shots.map(([t, d], i) => writeFile(resolve(dir, `${String(i).padStart(3, '0')}-${t - t0}ms.jpg`), Buffer.from(d, 'base64'))));

    const fail = (msg) => failures.push(`${run.name}: ${msg}`);
    const firstPaint = frames.findIndex((f) => f[3]);
    if (firstPaint < 0) fail('nothing was ever painted');
    else {
      const gap = frames.slice(firstPaint).find((f) => !f[3]);
      if (gap) fail(`the screen went empty at ${gap[0]} ms after content had been painted`);
    }
    if (run.intro) {
      const first = frames.findIndex((f) => f[1] > 0);
      if (first < 0) fail('the welcome card never showed');
      else {
        if (run.cssDelay && frames[first][0] > run.cssDelay) fail(`the welcome card waited for the stylesheet (first shown at ${frames[first][0]} ms)`);
        const lost = frames.slice(first).find((f) => f[1] === 0);
        if (lost) fail(`the welcome card disappeared at ${lost[0]} ms (first shown at ${frames[first][0]} ms)`);
        if (!run.phone) {
          const [, , , , left, right] = frames[first];
          const moved = frames.slice(first).find(f => f[4] !== null &&
            (Math.abs(f[4] - left) > JUMP_PX || Math.abs(f[5] - right) > JUMP_PX));
          if (moved) fail(`welcome bounds moved from ${left}–${right} to ${moved[4]}–${moved[5]} at ${moved[0]} ms`);
        }
        const top = frames[first][2];
        const jump = frames.slice(first).find((f) => f[2] !== null && Math.abs(f[2] - top) > JUMP_PX);
        if (jump) fail(`the welcome card moved from ${top}px to ${jump[2]}px at ${jump[0]} ms`);
      }
    }
    if (keys.length) fail(`raw translation key on screen: ${[...new Set(keys.map((k) => k[1]))].join(', ')}`);
    console.log(`${run.name}: ${frames.length} frames, ${shots.length} screenshots, first paint ${firstPaint >= 0 ? frames[firstPaint][0] : '-'} ms`);
  }
} finally {
  await browser.close();
}

if (failures.length) {
  console.error(`\nFirst paint check failed (frames in first-paint-evidence/):\n- ${failures.join('\n- ')}`);
  process.exit(1);
}
console.log('First paint check passed: nothing blinked, flashed or jumped.');
