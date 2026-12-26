import { afterEach, expect, it, vi } from 'vitest';
import { activateStyles, phoneStyleLoader, phoneStyles } from '../build/phone-styles';

const rule = '@media (min-width:0){.panel{background:url(./panel.png);color:blue}}';
const sheet = rule.repeat(9000);
const files = ['first.css', 'second.css', 'third.css'];

it('preserves the original CSS exactly and cuts only between complete rules', () => {
  const parts = phoneStyles(sheet);
  expect(parts).toHaveLength(5);
  expect(parts.map(part => part.source).join('')).toBe(sheet);
  for (const part of parts) {
    expect(part.source).toBe(rule.repeat(part.source.length / rule.length));
    expect(part.file).toMatch(/^phone-shell-\d-[0-9a-f]{16}\.css$/);
  }
  expect(phoneStyles(rule)).toEqual([]);
  expect(phoneStyles('@import "other.css";' + sheet)).toEqual([]);
  expect(phoneStyles('@namespace url(http://www.w3.org/1999/xhtml);' + sheet)).toEqual([]);
});

afterEach(() => { vi.useRealTimers(); });

function setup(phone: boolean, theme = 'winter') {
  vi.useFakeTimers();
  const doc = document.implementation.createHTMLDocument();
  Object.defineProperty(doc, 'hidden', { value: false });
  doc.head.innerHTML = '<style data-critical></style><style data-wide-utilities></style>';
  const target: { __mainCss?: (prepare?: (links: HTMLLinkElement[]) => Promise<void>) => Promise<void> } = {};
  const loader = new Function('d', 's', 'window', 'navigator',
    'var p,h="/assets/index.css";' + activateStyles + phoneStyleLoader({ winter: files, system: [] }));
  loader(doc, { theme, phoneWelcome: phone ? 'on' : undefined }, target, {});
  const links = () => Array.from(doc.head.querySelectorAll<HTMLLinkElement>('link[rel=stylesheet]:not([disabled])'));
  return { doc, target, links };
}

it('keeps desktop on its normal loader and activates the phone sheets in order as a unit', async () => {
  expect(setup(false).target.__mainCss).toBeUndefined();
  expect(setup(true, 'system').target.__mainCss).toBeUndefined();
  const { doc, target, links } = setup(true);
  expect(doc.querySelectorAll('link')).toHaveLength(0);
  const done = target.__mainCss!();
  expect(target.__mainCss!()).toBe(done);
  expect(doc.querySelectorAll('link[rel=preload]')).toHaveLength(3);
  const original = 'link[href="/assets/index.css"][rel="stylesheet"]';
  expect(doc.querySelector(original)?.hasAttribute('disabled')).toBe(true);
  for (const file of files) {
    await vi.runAllTimersAsync();
    const active = links();
    const link = active[active.length - 1];
    expect(link.getAttribute('href')).toBe('/assets/' + file);
    expect(active.every(node => node.media === 'not all' && node.dataset.sheetLook === 'winter')).toBe(true);
    link.dispatchEvent(new Event('load'));
  }
  await done;
  expect(doc.querySelectorAll(original)).toHaveLength(1);
  expect(doc.querySelector(original)?.hasAttribute('disabled')).toBe(true);
  expect(links().map(node => node.media)).toEqual(['all', 'all', 'all']);
  expect(links()[2].nextElementSibling).toBe(doc.querySelector('[data-wide-utilities]'));
});

it.each([true, false])('keeps the sheets inactive until theme setup settles (success %s)', async success => {
  const { target, links } = setup(true);
  const before: string[][] = [];
  const done = target.__mainCss!(async sheets => {
    before.push(sheets.map(sheet => sheet.media));
    if (!success) throw new Error('theme setup unavailable');
  });
  for (let i = 0; i < files.length; i++) {
    await vi.runAllTimersAsync();
    links()[i].dispatchEvent(new Event('load'));
  }
  await done;
  expect(before).toEqual([['not all', 'not all', 'not all']]);
  expect(links().map(sheet => sheet.media)).toEqual(['all', 'all', 'all']);
});

it('discards partial sheets and waits for the full stylesheet on a failed part', async () => {
  const { doc, target, links } = setup(true);
  const done = target.__mainCss!();
  const fallback = doc.querySelector('link[disabled]');
  await vi.runAllTimersAsync();
  links()[0].dispatchEvent(new Event('load'));
  await vi.runAllTimersAsync();
  links()[1].dispatchEvent(new Event('error'));
  await vi.runAllTimersAsync();
  expect(links().map(node => node.getAttribute('href'))).toEqual(['/assets/index.css']);
  expect(links()[0]).toBe(fallback);
  links()[0].dispatchEvent(new Event('load'));
  await done;
});

it('switches the first-frame copy off once every sheet applies, and keeps it when one is missing', () => {
  const retire = new Function('document', activateStyles + 'return retire;');
  for (const [sheets, media] of [[[{}, {}], 'not all'], [[{}, null], ''], [[], '']] as const) {
    const doc = document.implementation.createHTMLDocument();
    doc.head.innerHTML = '<style data-critical></style>';
    retire(doc)(sheets.map(sheet => ({ sheet })));
    expect(doc.querySelector<HTMLStyleElement>('[data-critical]')!.media).toBe(media);
  }
});
