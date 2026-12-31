import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { expect, it } from 'vitest';
import { planKey } from '../components/pricing/plan-key';

const css = (name: string) => readFileSync(resolve(__dirname, '../styles', name + '.css'), 'utf8');

it('uses solid plan keys and keeps the original finish for other themes', () => {
  expect(planKey('immersive')).toEqual({ background: '#f1f1f1', color: '#101010' });
  expect(planKey('immersive', true)).toEqual({ background: '#111114', color: '#ffffff' });
  expect(planKey('system').backgroundImage).toContain('linear-gradient(135deg');
  expect(planKey('system').boxShadow).toContain('inset');
});

it('flattens nested gallery surfaces without stripping thumbnail captions', () => {
  const gallery = css('creator-gallery');
  const tokens = gallery.split("html[data-theme='immersive'] body [data-gallery-look] {")[1].split('}')[0];
  expect(tokens).toContain('--cg-card: #202020');
  expect(tokens).toContain('--cg-rim: none');
  expect(tokens).toContain('--cg-shadow: none');
  expect(gallery).toMatch(/\[data-gallery-tile-meta\] \{[^}]*linear-gradient\(transparent/);
});

it('spaces the Settings selector inside the heading at every width', () => {
  const style = document.createElement('style');
  const selector = "html[data-theme='immersive'] [data-im-settings] [data-im-title] h1";
  style.textContent = css('immersive-responsive').slice(css('immersive-responsive').lastIndexOf(selector));
  const root = document.documentElement;
  const previous = root.dataset.theme;
  const page = document.createElement('div');
  page.innerHTML = '<div data-im-settings><div data-im-title><h1>Settings<select data-im-categories><option>Profile</option></select></h1></div></div>';
  document.head.append(style);
  document.body.append(page);
  try {
    root.dataset.theme = 'immersive';
    const heading = getComputedStyle(page.querySelector('h1')!);
    expect(heading.display).toBe('flex');
    expect(heading.gap).toBe('8px 12px');
    expect(heading.flexWrap).toBe('wrap');
    root.dataset.theme = 'system';
    expect(getComputedStyle(page.querySelector('h1')!).gap).not.toBe('8px 12px');
  } finally {
    if (previous === undefined) delete root.dataset.theme;
    else root.dataset.theme = previous;
    page.remove();
    style.remove();
  }
});

it('switches flat control tokens with tone while preserving readers and media', () => {
  const sheet = readFileSync(resolve(__dirname, '../index.css'), 'utf8');
  const controls = sheet.slice(sheet.indexOf('/* Keep shared controls flat'), sheet.indexOf('/* Keep the outgoing guide'));
  const style = document.createElement('style');
  style.textContent = controls;
  document.head.append(style);
  const root = document.documentElement;
  const previous = { ...root.dataset };
  const media = document.createElement('aside');
  media.dataset.keepDark = '';
  document.body.append(media);
  const token = (el: HTMLElement, name: string) => getComputedStyle(el).getPropertyValue('--control-' + name).trim();
  try {
    root.dataset.theme = 'immersive';
    root.dataset.systemTone = 'light';
    delete root.dataset.imStandalone;
    expect(token(root, 'fill')).toBe('#ededed');
    expect(token(root, 'raised')).toBe('#dedede');
    expect(token(root, 'ink')).toBe('#101010');
    expect(token(media, 'fill')).toBe('#272727');
    root.dataset.imStandalone = 'reader';
    expect(token(root, 'fill')).toBe('#272727');
    delete root.dataset.imStandalone;
    root.dataset.systemTone = 'dark';
    expect(token(root, 'fill')).toBe('#272727');
  } finally {
    for (const key of ['theme', 'systemTone', 'imStandalone']) {
      if (previous[key] === undefined) delete root.dataset[key];
      else root.dataset[key] = previous[key];
    }
    style.remove();
    media.remove();
  }
});
