import { expect, it } from 'vitest';
import { categories, failures, limits, measure } from '../build/release-budgets.mjs';
import { summarizeNode } from '../build/paint-diagnostics.mjs';

it('keeps simulated timings separate from observed renderer events and excludes request data', () => {
  const timing = { startTime: 1100, endTime: 1206, duration: 106 };
  const event = { ts: 5000, dur: 26500, pid: 7, tid: 2, cat: 'devtools.timeline' };
  const layout = { ...event, name: 'Layout', dur: 18000, args: { text: 'private' } };
  expect(summarizeNode({ type: 'cpu', event }, timing, [
    layout, { ...layout, tid: 3 }, { ...layout, ts: 31500 },
  ])).toEqual({ start: 1100, end: 1206, duration: 106, observed: 26.5, spans: [['Layout', 18]] });
  const request = { url: 'https://riftn.com/assets/welcome.js?session=private' };
  const moduleEvent = { ...layout, cat: 'v8', name: 'v8.evaluateModule', args: { fileName: request.url } };
  expect(summarizeNode({ type: 'cpu', event }, timing, [moduleEvent])).toMatchObject({
    spans: [['v8.evaluateModule', 18, 'welcome.js']],
  });
  expect(summarizeNode({ type: 'network', request: { url: 'https://riftn.com/cdn-cgi/rum?private' } }, timing, []))
    .toMatchObject({ request: 'Cloudflare RUM' });
  expect(summarizeNode({ type: 'network', request }, timing, [])).toEqual({
    start: 1100, end: 1206, duration: 106, request: 'welcome.js',
  });
});

const pass = { ...limits, performance: 91, accessibility: 100, 'best-practices': 100, seo: 100, 'agentic-browsing': 100 };

it('rejects a single score of 90 in any category even when the median passes', () => {
  expect(failures([pass, pass, pass])).toEqual([]);
  for (const key of categories) {
    expect(failures([pass, { ...pass, [key]: 90 }, pass])).toEqual([key]);
  }
});

it('enforces the transfer, blocking and boot budgets on three cold loads', () => {
  for (const [key, limit] of Object.entries(limits)) {
    const over = { ...pass, [key]: limit + 1 };
    expect(failures([over, pass, pass])).toEqual([]);
    expect(failures([over, pass, over])).toEqual([key]);
  }
  expect(() => failures([pass, pass])).toThrow();
});

it('rejects incomplete or redirected reports and mixed form factors', () => {
  const report = { configSettings: { formFactor: 'mobile' }, finalDisplayedUrl: 'https://riftn.com/',
    categories: Object.fromEntries(categories.map(key => [key, { score: 1 }])),
    audits: { 'network-requests': { details: { items: [
      { url: 'https://riftn.com/assets/phone-shell-0-test.css', statusCode: 200, resourceType: 'Stylesheet' },
    ] } }, 'resource-summary': { details: { items: [{ resourceType: 'script', transferSize: 123 }] } },
      'total-blocking-time': { numericValue: 0 }, 'bootup-time': { numericValue: 500 },
      'largest-contentful-paint': { numericValue: 1400 }, 'total-byte-weight': { numericValue: 1200000 } } };
  expect(measure(report, 'mobile')).toMatchObject({ jsBytes: 123, tbt: 0, performance: 100 });
  report.audits['network-requests'].details.items.push({
    url: 'https://riftn.com/assets/index-ABC.s5.css', statusCode: 200, resourceType: 'Stylesheet',
  });
  expect(failures([pass, measure(report, 'mobile'), pass])).toEqual(['duplicate Home stylesheet']);
  expect(() => measure(report, 'desktop')).toThrow();
  expect(() => measure({ ...report, categories: {} }, 'mobile')).toThrow();
  expect(() => measure({ ...report, finalDisplayedUrl: 'https://riftn.com/login' }, 'mobile')).toThrow();
});
