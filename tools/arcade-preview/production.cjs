const { mkdirSync, appendFileSync } = require('node:fs');
const assert = require('node:assert/strict');
const { PNG } = require('pngjs');
const engine = process.argv[2];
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
  const save = name => page.screenshot({ path: out + '/' + width + '-' + name + '.png', timeout: 10000 });
  const play = page.locator('[data-street-play]');
  const ready = page.locator('[data-street-world][data-ready][data-revealed] canvas');
  const start = Date.now();
  try {
    await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 45000 });
    const gpu = await page.evaluate(() => {
      const gl = document.createElement('canvas').getContext('webgl2');
      if (!gl) return 'WebGL 2 unavailable';
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      const name = ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : 'WebGL 2';
      gl.getExtension('WEBGL_lose_context')?.loseContext();
      return name;
    });
    log(engine + ' ' + width + '×' + height + ' — ' + gpu);
    await ready.or(page.locator('[data-game-card]').first()).first().waitFor({ timeout: 65000 });
    assert.ok(await ready.isVisible(), 'Fell back to list');
    await page.waitForSelector('[data-street-lights]', { state: 'detached', timeout: 10000 });
    log('Ready in ' + (Date.now() - start) + ' ms');
    assert.equal(await play.count(), 0, 'Actions visible at entrance');
    await save('street');
    await page.keyboard.press('PageUp');
    await play.waitFor({ timeout: 45000 });
    assert.match(await play.innerText(), /home/i);
    await save('home');
    const clip = { x: width / 2 - 60, y: height / 2 - 58, width: 120, height: 116 };
    async function motion(label, pointer) {
      const deltas = [];
      let prev;
      for (let i = 0; i < 4; i++) {
        const sweep = async () => {
          for (let step = 0; step < 16; step++) {
            const t = (i % 2 ? step : 15 - step) / 15;
            await page.mouse.move(width * (.28 + .44 * t), height * .45);
            await page.waitForTimeout(32);
          }
        };
        const moving = pointer ? sweep() : Promise.resolve();
        await page.waitForTimeout(320);
        const [shot] = await Promise.all([page.screenshot({ clip, path: out + '/' + width + '-' + label + i + '.png', timeout: 10000 }), moving]);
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
    await check(browser, 1280, 800);
    await check(browser, 390, 844);
    assert.equal((await fetch('https://riftn.com/version.json').then(r => r.json())).revision, info.revision);
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
