const { mkdirSync, appendFileSync } = require('node:fs');
const assert = require('node:assert/strict');
const { PNG } = require('pngjs');
const engine = process.argv[2];
const width = Number(process.argv[3]);
assert.ok(width === 1280 || width === 390);
const url = 'https://riftn.com/arcade';
const out = 'arcade-preview';
mkdirSync(out, { recursive: true });

function log(message) {
  console.log(message);
  appendFileSync(process.env.GITHUB_STEP_SUMMARY, message + '\n\n');
}

// Count pixels in the middle of the portal, away from the sky, HUD and pointer.
function changed(a, b) {
  let count = 0;
  for (let i = 0; i < a.length; i += 4) {
    if (Math.abs(a[i] - b[i]) + Math.abs(a[i+1] - b[i+1]) + Math.abs(a[i+2] - b[i+2]) > 12) count++;
  }
  return Math.round(count * 4000 / a.length) / 10;
}

async function check(browser, width, height) {
  const page = await browser.newPage({ viewport: { width, height }, hasTouch: width < 600, locale: 'en-US', reducedMotion: 'no-preference' });
  const save = name => page.screenshot({ path: out + '/' + width + '-' + name + '.png', timeout: 45000 });
  const play = page.locator('[data-street-play]');
  const ready = page.locator('[data-street-world][data-ready][data-revealed] canvas');
  page.on('console', message => {
    if (message.text().startsWith('Arcade timing ')) log(message.text());
  });
  page.on('pageerror', error => log('Page error: ' + error.name));
  // Measure the live page independently of the test browser's screenshot queue.
  await page.addInitScript(() => {
    if (window !== window.top) return;
    const times = {};
    function note(phase) {
      if (phase in times) return;
      times[phase] = Math.round(performance.now());
      console.info('Arcade timing ' + phase + ' ' + times[phase] + ' ms');
    }
    document.addEventListener('webglcontextlost', e => {
      if (e.target.closest?.('[data-street-world]')) note('lost');
    }, true);
    const observer = new MutationObserver(() => {
      const world = document.querySelector('[data-street-world]');
      if (document.querySelector('[data-street-lights]')) note('loader');
      if (document.querySelector('[data-game-card]') && !world) note('list');
      if (!world?.querySelector('canvas')) return;
      note('canvas');
      if (world.hasAttribute('data-ready')) note('ready');
      if (world.hasAttribute('data-revealed')) note('revealed');
      if (times.ready && times.revealed && !document.querySelector('[data-street-lights]')) {
        note('clear');
        observer.disconnect();
      }
    });
    observer.observe(document, { childList: true, subtree: true, attributes: true, attributeFilter: ['data-ready', 'data-revealed'] });
    window.arcadeCheckTimes = times;
  });
  try {
    log(engine + ' ' + width + '×' + height);
    await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 45000 });
    // Keep measuring late loads so their motion checks can still run.
    await ready.or(page.locator('[data-game-card]').first()).first().waitFor({ timeout: 120000 });
    assert.ok(await ready.isVisible(), 'Fell back to list');
    await page.waitForSelector('[data-street-lights]', { state: 'detached', timeout: 45000 });
    const timings = await page.evaluate(() => window.arcadeCheckTimes);
    assert.ok(timings.clear && !timings.list && !timings.lost, 'Street did not stay visible');
    const visible = Math.max(timings.ready, timings.revealed);
    if (visible > 65000 || timings.clear - visible > 10000) {
      log('Failed loading time budget ' + JSON.stringify(timings));
      process.exitCode = 1;
    }
    const gpu = await ready.evaluate(canvas => {
      const gl = canvas.getContext('webgl2');
      if (!gl) return 'WebGL 2 unavailable';
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      return (ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : 'WebGL 2') + ' ' + canvas.width + '×' + canvas.height;
    });
    log('Street renderer ' + gpu);
    log('Ready in ' + timings.clear + ' ms');
    assert.equal(await play.count(), 0, 'Actions visible at entrance');
    await save('street');
    await page.keyboard.press('PageUp');
    await play.waitFor({ timeout: 120000 });
    assert.match(await play.innerText(), /home/i);
    await save('home');
    const clip = { x: width / 2 - 60, y: height / 2 - 58, width: 120, height: 116 };
    async function motion(label, pointer) {
      const deltas = [];
      let prev;
      for (let i = 0; i < 4; i++) {
        let captured = false;
        const sweep = async () => {
          for (let step = 0; !captured || step < 16; step++) {
            const t = Math.abs((step % 30) - 15) / 15;
            await page.mouse.move(width * (.28 + .44 * t), height * .45);
            await page.waitForTimeout(32);
          }
        };
        const moving = pointer ? sweep() : Promise.resolve();
        await page.waitForTimeout(320);
        const [shot] = await Promise.all([page.screenshot({ clip, path: out + '/' + width + '-' + label + i + '.png', timeout: 45000 }).finally(() => { captured = true; }), moving]);
        const data = PNG.sync.read(shot).data;
        if (prev) deltas.push(changed(prev, data));
        prev = data;
      }
      log(label + ' changed pixels (%) ' + deltas.join(', '));
      assert.ok(deltas.every(n => n > .5), 'Static portal during ' + label);
    }
    await motion('idle', false);
    await motion('hover', true);
    await page.keyboard.down('w');
    // The street limits walking to 50 ms per frame on slower renderers.
    await page.evaluate(() => new Promise(resolve => {
      let total = 0, last = performance.now();
      function advance(now) {
        total += Math.min(50, Math.max(0, now - last));
        last = now;
        if (total >= 1600) resolve();
        else requestAnimationFrame(advance);
      }
      requestAnimationFrame(advance);
    }));
    await page.keyboard.up('w');
    await play.waitFor({ state: 'detached', timeout: 12000 });
    await page.waitForTimeout(1500);
    await save('near');
    await motion('near', false);
    await motion('near-hover', true);
    assert.ok(await ready.isVisible());
    assert.equal(page.url(), url);
  } catch (error) {
    await save('failure').catch(() => {});
    log('Failed at ' + width + ' px — ' + error.message.split('\n')[0]);
    process.exitCode = 1;
  } finally { await page.close(); }
}

(async () => {
  const browser = await require('playwright')[engine].launch({ headless: false });
  try {
    const info = await fetch('https://riftn.com/version.json').then(r => r.json());
    log('Production revision ' + info.revision);
    await check(browser, width, width === 1280 ? 800 : 844);
    assert.equal((await fetch('https://riftn.com/version.json').then(r => r.json())).revision, info.revision);
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
