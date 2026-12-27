const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { build } = require('esbuild');
const { chromium } = require('playwright-core');
const out = 'arcade-preview';
const file = path.resolve(out, 'Riftn-Arcade-Cabinets.html');
const games = [
  ['tide-crown', 'Tide Crown', 'tide-crown-2.jpg', 'Arnoud', [0.3, 0.5]],
  ['street-slayer', 'Street Slayer', 'street-slayer.webp', 'Riftn', [0.6, 0.6]],
  ['faultline', 'Faultline', 'faultline.webp', 'Jesse Cochran'],
  ['claude-of-duty', 'Riftoff', 'claude-of-duty-2.webp', 'Riftn', [.7,.5]],
  ['home-for-christmas', 'Home for Christmas', 'home-for-christmas.webp', 'Riftn', [.55,.6]],
  ['kings-gambit', 'Crownfall', 'kings-gambit.webp', 'Alex Nguyen', [.5,.4]],
  ['square', 'Town Hall Square', 'town-hall-square-snow.webp', 'Riftn', [.3,.4]],
];
async function bundle() {
  const signs = {};
  const places = games.map(([id, title, filename, name, focus]) => {
    const mime = filename.endsWith('.jpg') ? 'jpeg' : 'webp';
    const art = 'data:image/' + mime + ';base64,' + fs.readFileSync('public/arcade/' + filename).toString('base64');
    signs['/arcade/signs/' + id + '.svg'] = fs.readFileSync('public/arcade/signs/' + id + '.svg', 'utf8');
    const handle = ({'tide-crown':'arnoud',faultline:'c0chraniz3r','kings-gambit':'alexngdev99'})[id] || 'riftn';
    const avatar = handle === 'riftn' ? 'data:image/png;base64,' + fs.readFileSync('public/icon-192.png').toString('base64')
      : handle === 'alexngdev99' ? 'data:image/webp;base64,' + fs.readFileSync('public/arcade/makers/alexngdev99.webp').toString('base64') : undefined;
    return { id, title, art, focus, end: id === 'square', by: 'Created by', maker: { name, handle, avatar }, price: 'Price: Free' };
  });
  const result = await build({
    entryPoints: ['tools/arcade-preview/street.js'], bundle: true, minify: true,
    format: 'iife', platform: 'browser', write: false, nodePaths: [process.env.NODE_PATH],
    alias: { '@': path.resolve('src') }, tsconfigRaw: { compilerOptions: {} },
    // Supply signs from the same commit when opened offline. No changes to the shaders.
    inject: [path.resolve('tools/arcade-preview/assets.js')],
  });
  const shell = fs.readFileSync('tools/arcade-preview/street.html', 'utf8');
  const data = JSON.stringify({ places, signs }).replaceAll('<', '\\u003c');
  const code = result.outputFiles[0].text.replace(/<\/script/gi, '<\\/script');
  fs.mkdirSync(out, { recursive: true });
  fs.writeFileSync(file, shell.replace('<!-- street -->', () =>
    '<script type="application/json" id="data">' + data + '</script><script>' + code + '</script>'));
}
async function inspect() {
  const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome',
    args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  try {
    for (const [label, width, height] of [['desktop', 1440, 900], ['phone', 390, 844]]) {
      const page = await browser.newPage({ viewport: { width, height }, hasTouch: label === 'phone' });
      const errors = [];
      page.on('pageerror', e => { errors.push(e.message); console.error(e); });
      page.on('console', e => { if (e.type() === 'error') { errors.push(e.text()); console.error(e.text()); } });
      const capture = async name => {
        await page.evaluate(moving => new Promise(resolve => {
          const start = performance.now();
          let frames = 0;
          function frame(now) {
            frames++;
            if (frames >= 2 && (!moving || (frames >= 40 && now - start > 1800))) resolve();
            else requestAnimationFrame(frame);
          }
          requestAnimationFrame(frame);
        }), name !== 'street');
        await page.screenshot({path: out + '/' + label + '-' + name + '.png', timeout: 30000});
      };
      try {
        await page.goto(pathToFileURL(file).href);
        await page.waitForSelector('body[data-ready] #world canvas', {timeout: 45000});
        await capture('street');
        if (label === 'desktop') await page.mouse.click(310, 350);
        else await page.locator('#action').tap();
        await page.waitForSelector('body[data-at="0"] #world canvas', {timeout: 45000});
        await capture('cabinet');
        if (label === 'desktop') await page.locator('#action').click();
        else await page.locator('#action').tap();
        await page.waitForSelector('dialog[open]', {timeout: 45000});
        await page.locator('#back').click();
        await page.waitForSelector('#world:not([data-going]) canvas');
        await page.locator('#search').selectOption('6');
        await page.waitForSelector('body[data-at="6"] #world canvas', {timeout: 45000});
        await page.waitForFunction(() => document.getElementById('next').disabled);
        await capture('square');
        if (errors.length) throw Error(errors.join('; '));
      } catch (e) {
        await page.screenshot({path: out + '/' + label + '-error.png'}).catch(() => {});
        throw e;
      } finally { await page.close(); }
    }
  } finally { await browser.close(); }
}
bundle().then(inspect).catch(e => { console.error(e); process.exitCode = 1; });
