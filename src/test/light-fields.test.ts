import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

/* A part that stays dark on a light theme has dark fields. Rules that give every
   field ink words must leave those out, or the words sit black on black. */
const read = (name: string) => readFileSync(`src/styles/${name}`, 'utf8');

describe('typing boxes on light themes', () => {
  it.each(['system-light.css', 'immersive-light.css'])('%s keeps ink out of dark fields', (name) => {
    const inked = read(name)
      .split('\n')
      .filter((line) => /:is\(input, textarea\)/.test(line) && /color: ?(#0b0b0d|rgba?\(11)/.test(line));
    expect(inked.length).toBeGreaterThan(0);
    for (const line of inked) expect(line).toContain('[data-keep-dark]');
  });

  it('gives a dark part dark controls', () => {
    const css = read('theme-controls.css');
    const rule = css.slice(css.indexOf('A part that stays dark on a light theme'));
    expect(rule).toContain('[data-keep-dark]:not(button, a, input, textarea');
    expect(rule).toMatch(/--control-ink: #fff/);
    expect(rule).toMatch(/--kit-primary-ink: #fff/);
  });
});
