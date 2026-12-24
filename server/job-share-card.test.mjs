import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { Resvg, initWasm } from '@resvg/resvg-wasm';
import { companyCover } from '../src/lib/careers-links.ts';
import { jobCardFacts, renderJobCardSvg } from './job-share-card.js';

const company = { name: 'Harbour <b>Coffee</b>', slug: 'harbourcoffee' };
const job = { title: 'Head barista', location: 'Lisbon', workplace: 'onsite', employment: 'full_time', salary: '€1.9K a month' };
const uri = (path, type) => `data:${type};base64,${readFileSync(new URL(path, import.meta.url)).toString('base64')}`;

test('says each fact once', () => {
  assert.equal(jobCardFacts(job), 'Lisbon · On site · Full time');
  assert.equal(jobCardFacts({ ...job, location: 'remote', workplace: 'remote' }), 'remote · Full time');
});

test('draws a 1200 by 630 card with and without a picture', async () => {
  await initWasm(readFileSync(new URL('../node_modules/@resvg/resvg-wasm/index_bg.wasm', import.meta.url))).catch(() => {});
  const fontBuffers = ['manrope-500', 'manrope-700', 'mono'].map((f) => readFileSync(new URL(`../public/brand-kit/font/${f}.ttf`, import.meta.url)));
  const logo = uri('../public/brand-kit/brand/riftn-logo-white.png', 'image/png');
  const picture = process.env.JOB_PICTURE ? `data:image/jpeg;base64,${readFileSync(process.env.JOB_PICTURE).toString('base64')}` : uri('../public/brand-kit/bg/bg-05.jpg', 'image/jpeg');
  const artwork = uri(`../public${companyCover(company.slug).art}`, 'image/jpeg');
  mkdirSync('post-card-checks', { recursive: true });
  const cards = {
    picture: renderJobCardSvg(company, job, { logo, picture }),
    artwork: renderJobCardSvg(company, job, { logo, artwork }),
    long: renderJobCardSvg(company, { ...job, title: 'Senior community and partnerships manager for the Nordics', salary: '' }, { logo, picture }),
  };
  for (const [name, svg] of Object.entries(cards)) {
    assert.ok(svg.includes('Harbour &lt;b&gt;') && !svg.includes('<b>'));
    const renderer = new Resvg(svg, { font: { fontBuffers, defaultFontFamily: 'Manrope' } });
    const image = renderer.render();
    try {
      assert.deepEqual([image.width, image.height], [1200, 630]);
      writeFileSync(`post-card-checks/job-${name}.png`, image.asPng());
    } finally { image.free(); renderer.free(); }
  }
});
