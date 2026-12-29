import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

const css = readFileSync(resolve(__dirname, '../styles/system-light.css'), 'utf8');
const rules = css.split('\n').filter(line => /bg-white\//.test(line) && /background-color:/.test(line)).join('\n');

function fill(html: string) {
  document.body.innerHTML = `<div id="root">${html}</div>`;
  return getComputedStyle(document.querySelector('#root > *')!).backgroundColor.replace(/\s/g, '');
}

describe('washes that belong to a state on System Light', () => {
  let style: HTMLStyleElement;
  beforeEach(() => {
    document.documentElement.setAttribute('data-theme', 'system');
    document.documentElement.setAttribute('data-system-tone', 'light');
    style = document.head.appendChild(Object.assign(document.createElement('style'), { textContent: rules }));
  });
  afterEach(() => { style.remove(); document.documentElement.removeAttribute('data-system-tone'); });

  it('leave a menu row clear until it is reached', () => {
    expect(fill('<div class="focus:bg-white/10"></div>')).toMatch(/transparent|rgba\(0,0,0,0\)/);
    expect(fill('<div class="focus:bg-white/10 data-[highlighted]:bg-white/10" data-highlighted></div>')).toBe('rgba(11,11,13,0.045)');
  });

  it('show which button is picked', () => {
    const cls = 'text-white/60 aria-pressed:bg-white/10';
    expect(fill(`<button class="${cls}" aria-pressed="false"></button>`)).toMatch(/transparent|rgba\(0,0,0,0\)/);
    expect(fill(`<button class="${cls}" aria-pressed="true"></button>`)).toBe('rgba(11,11,13,0.1)');
  });

  it('keep a resting fill', () => {
    expect(fill('<div class="bg-white/5 focus:bg-white/10"></div>')).toBe('rgba(11,11,13,0.045)');
  });
});
