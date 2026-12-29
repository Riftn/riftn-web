import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const SOURCE = readFileSync(resolve(__dirname, '../pages/app/BuilderPreviewPage.tsx'), 'utf8');
const STYLES = readFileSync(resolve(__dirname, '../index.css'), 'utf8');
const CHESS = readFileSync(resolve(__dirname, '../pages/ArcadeChessOnlinePage.tsx'), 'utf8');

describe('Builder theme background', () => {
  it('uses the shared canvas surface contract', () => {
    expect(SOURCE).toContain('data-theme-page-surface');
    expect(SOURCE).toContain('BuilderManageSheet');
    expect(SOURCE).not.toContain('BuilderWorkshop');
    expect(STYLES).toMatch(/\[data-glass-page\]\s*\{\s*background-color: transparent !important;/);
  });

  it('keeps the online lobby above the shared canvas without changing the game surface', () => {
    expect(CHESS).toContain('data-glass-page data-theme-page-surface className="relative z-[1] min-h-screen bg-black"');
    expect(CHESS).toContain('className="fixed inset-0 z-[100] bg-black"');
  });
});
