import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const read = (file: string) => readFileSync(resolve(__dirname, '..', file), 'utf8');
const immersive = read('styles/immersive-surfaces.css');
const system = read('styles/system-immersive.css');
const light = read('styles/system-light.css');

describe('Immersive surface ownership', () => {
  it('scopes the page kit, panels and feed to Immersive', () => {
    expect(read('main.tsx')).toContain('./styles/immersive-surfaces.css');
    for (const surface of ['[data-kit-body]', '[data-side-panel]', '[data-feed-item]']) {
      expect(immersive).toContain(surface);
    }
    expect(immersive).toContain("html[data-theme='immersive']");
    expect(immersive).not.toContain('data-system-tone');
    expect(system).not.toContain('immersive');
  });

  it('keeps System Light dividers independent', () => {
    expect(light).toContain('--system-hairline:');
    expect(immersive).toContain('--immersive-hairline:');
    expect(immersive).not.toContain('--system-hairline');
  });
});
