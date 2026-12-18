import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const read = (file: string) => readFileSync(resolve(__dirname, '..', file), 'utf8');
const immersive = read('styles/immersive-surfaces.css');
const system = read('styles/system-immersive.css');
const light = read('styles/system-light.css');

describe('Immersive surface ownership', () => {
  it('scopes the page kit, panels and feed to Immersive', () => {
    expect(read('lib/theme-css.ts')).toContain("immersive: () => import('@/styles/immersive.css')");
    const bundle = read('styles/immersive.css');
    for (const part of ['shell', 'surfaces', 'desktop', 'pages']) {
      expect(bundle).toContain(`@import './immersive-${part}.css'`);
    }
    for (const entry of ['main.tsx', 'components/app/AppLayout.tsx',
      'components/app/navigation/ImmersiveStandalone.tsx', 'pages/app/FullScreenChatPage.tsx']) {
      expect(read(entry)).not.toMatch(/import ['"][^'"]*\/styles\/immersive[^'"]*\.css['"]/);
    }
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
