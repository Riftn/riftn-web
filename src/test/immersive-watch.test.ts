import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

describe('Immersive watch mode', () => {
  it('uses the active clip shape and releases the slot for fullscreen, mini and comments', () => {
    const viewer = readFileSync('src/components/app/cards/ShortsViewer.tsx', 'utf8');
    expect(viewer).toContain("theme === 'immersive' && isMobile");
    expect(viewer).toContain('!isFullscreen && !showComments && !mini.minimized');
    expect(viewer).toContain('slideRatio?.id === currentShort?.id');
    expect(viewer).toContain('watchLayout={watchLayout}');
    const slide = readFileSync('src/components/app/cards/VideoSlide.tsx', 'utf8');
    expect(slide).toMatch(/const watch = .*watchLayout.*videoRatio > 1/);
    expect(slide).toContain('const glowStage = !watch &&');
    expect(viewer).toContain('onClick={mini.minimize}');
  });
});
