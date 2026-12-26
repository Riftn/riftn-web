// Run from the web root with BROWSER_DEPS pointing to the browser test dependencies.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';

const require = createRequire(resolve(process.env.BROWSER_DEPS, 'package.json'));
const { build } = require('esbuild');
const { chromium } = require('playwright');

// Mount the rows after the first render, as when Settings opens behind AuthGate.
const bundle = await build({
  stdin: {
    loader: 'tsx', resolveDir: process.cwd(),
    contents: `
      import { useRef, useState } from 'react';
      import { createRoot } from 'react-dom/client';
      import { LookCarousel } from '@/components/app/settings/LookCarousel';
      import { useWheelSideways } from '@/hooks/use-wheel-sideways';

      window.picks = 0;
      function Settings() {
        const ref = useRef(null);
        const [ready, setReady] = useState(false);
        useWheelSideways(ref, ready);
        if (!ready) return <button onClick={() => setReady(true)}>Open</button>;
        const cards = Array.from({ length: 7 }, (_, i) =>
          <button key={i} onClick={() => window.picks++}>{i}</button>);
        return <div ref={ref}>
          <div data-settings-tabs="">{cards}</div>
          <div data-settings-options="">{cards}</div>
          <LookCarousel label="Looks" activeIndex={0}>{cards}</LookCarousel>
        </div>;
      }
      createRoot(document.querySelector('main')).render(<Settings />);
    `,
  },
  jsx: 'automatic', bundle: true, write: false,
  alias: { '@': resolve('src') },
  nodePaths: [resolve(process.env.BROWSER_DEPS, 'node_modules')],
});

const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
try {
  const page = await browser.newPage();
  await page.setContent(`<style>
    main > div > div { display:flex; width:400px; overflow-x:auto }
    button { flex:none; width:110px; height:80px; scroll-snap-align:start }
    .look-carousel { scroll-snap-type:x mandatory }
  </style><main></main>`);
  await page.addScriptTag({ content: bundle.outputFiles[0].text });
  await page.getByText('Open').click();
  const tabs = page.locator('[data-settings-tabs]');
  const themes = page.locator('[data-settings-options]').first();
  const looks = page.getByRole('radiogroup');
  const left = row => row.evaluate(el => el.scrollLeft);
  async function drag(row, dx, dy = 0) {
    const { x, y } = await row.boundingBox();
    await page.mouse.move(x + 300, y + 40);
    await page.mouse.down();
    await page.mouse.move(x + 300 + dx, y + 40 + dy, { steps: 10 });
    await page.mouse.up();
  }

  await tabs.hover();
  await page.mouse.wheel(0, 100);
  await page.waitForFunction(() => document.querySelector('[data-settings-tabs]').scrollLeft > 0);
  for (const row of [tabs, themes, looks]) {
    const before = await left(row);
    await drag(row, -170);
    assert.ok(await left(row) > before);
  }
  assert.equal(await looks.evaluate(el => getComputedStyle(el).scrollSnapType), 'x mandatory');
  await drag(themes, 32);
  assert.equal(await left(themes), 138);
  assert.equal(await page.evaluate(() => window.picks), 0);
  await drag(themes, 12, 65);
  assert.equal(await left(themes), 138);
  const { x, y } = await looks.boundingBox();
  await page.mouse.move(x + 275, y + 40);
  await page.mouse.down();
  await page.mouse.move(x + 200, y + 40);
  assert.equal(await looks.evaluate(el => el.style.scrollSnapType), 'none');
  await page.evaluate(() => window.dispatchEvent(new Event('blur')));
  assert.equal(await looks.evaluate(el => el.style.scrollSnapType), '');
  await page.mouse.up();
  await themes.click({ position: { x: 300, y: 40 } });
  assert.equal(await page.evaluate(() => window.picks), 1);
} finally {
  await browser.close();
}
