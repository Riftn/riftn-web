import { expect, it } from 'vitest';
import { categories, failures, limits, measure } from '../build/release-budgets.mjs';

const pass = { ...limits, performance: 91, accessibility: 100, 'best-practices': 100, seo: 100 };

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
      'total-blocking-time': { numericValue: 0 }, 'bootup-time': { numericValue: 500 } } };
  expect(measure(report, 'mobile')).toMatchObject({ jsBytes: 123, tbt: 0, performance: 100 });
  report.audits['network-requests'].details.items.push({
    url: 'https://riftn.com/assets/index-ABC.s5.css', statusCode: 200, resourceType: 'Stylesheet',
  });
  expect(failures([pass, measure(report, 'mobile'), pass])).toEqual(['duplicate Home stylesheet']);
  expect(() => measure(report, 'desktop')).toThrow();
  expect(() => measure({ ...report, categories: {} }, 'mobile')).toThrow();
  expect(() => measure({ ...report, finalDisplayedUrl: 'https://riftn.com/login' }, 'mobile')).toThrow();
});
