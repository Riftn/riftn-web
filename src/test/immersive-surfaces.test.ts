import { describe, expect, it } from 'vitest';
import immersive from '../styles/immersive-surfaces.css?raw';
import system from '../styles/system-immersive.css?raw';
import light from '../styles/system-light.css?raw';

describe('Immersive surface ownership', () => {
  it('scopes the page kit, panels and feed to Immersive', () => {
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
