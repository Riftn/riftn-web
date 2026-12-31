import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const css = readFileSync('src/index.css', 'utf8');
const page = readFileSync('index.html', 'utf8');
const card = (name: string) => readFileSync(`src/components/app/cards/${name}.tsx`, 'utf8');

describe('Immersive phones: the name stands above the media', () => {
  it('keeps the author row in the flow, with no rule that moves it under or over the media', () => {
    expect(card('VideoCard')).toContain('data-card-head="plain"');
    expect(css).not.toContain('[data-card-head]:not([data-card-head="plain"])');
    expect(css).not.toMatch(/immersive[^{}]*data-card-head[^{}]*\{[^}]*(?:grid-row|grid-area|position: absolute)/);
  });

  it('draws the waiting cards the same way round', () => {
    expect(page).not.toMatch(/\.bskel-media \{ order: -1/);
  });
});
