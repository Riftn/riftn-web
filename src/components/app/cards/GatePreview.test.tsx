import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fireEvent, render } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { GatePreview } from './GatePreview';

vi.mock('@/lib/media-url', () => ({ cdnImageSrcSet: () => undefined }));

describe('paywall cover', () => {
  it('renders a neutral panel without requesting an empty image', () => {
    const { container } = render(<GatePreview className="w-full h-full" />);
    expect(container.querySelector('img')).toBeNull();
    expect(container.firstElementChild?.className).toContain('bg-zinc-900');
  });
  it('replaces a failed cover and can load the next post cover', () => {
    const { container, rerender } = render(<GatePreview src="https://example.test/cover.jpg" />);
    fireEvent.error(container.querySelector('img')!);
    expect(container.querySelector('img')).toBeNull();
    rerender(<GatePreview src="https://example.test/next.jpg" />);
    expect(container.querySelector('img')?.getAttribute('src')).toBe('https://example.test/next.jpg');
  });
  it('treats the feed adapter placeholder as a missing cover', () => {
    const { container } = render(<GatePreview src="/placeholder.svg" />);
    expect(container.querySelector('img')).toBeNull();
    expect(container.firstElementChild?.className).toContain('bg-zinc-900');
  });
});

describe('video poster protection', () => {
  const card = readFileSync(join(__dirname, 'VideoCard.tsx'), 'utf8');
  const covers = [...card.matchAll(/<GatePreview src=\{thumbnail\} className="([^"]+)"/g)];

  it.each(['isComboLocked', 'isPPVLocked'])('blurs only the image and retains the watermark for %s', gate => {
    const start = card.indexOf(gate + ' ? (');
    expect(start).toBeGreaterThan(0);
    const branch = card.slice(start, card.indexOf('data-gate-overlay', start));
    const classes = branch.match(/<GatePreview src=\{thumbnail\} className="([^"]+)"/)?.[1];
    const { container, rerender } = render(<GatePreview src="/first.jpg" className={classes} />);
    const image = container.querySelector('img')!;
    expect(image.classList.contains('blur-lg')).toBe(true);
    expect(container.textContent).toContain('RIFTN');
    expect(image.nextElementSibling?.classList.contains('blur-lg')).toBe(false);
    rerender(<GatePreview src="/next.jpg" className={classes} />);
    expect(container.querySelector('img')?.getAttribute('src')).toBe('/next.jpg');
    expect(container.querySelector('img')?.classList.contains('blur-lg')).toBe(true);
    expect(container.textContent).toContain('RIFTN');
  });

  it('leaves other gates and the ordinary playback poster clear', () => {
    expect(covers.filter(match => match[1].includes('blur-lg'))).toHaveLength(2);
    const posters: string[] = card.match(/onLoad=\{notePosterShape\}[\s\S]*?\/>/g) ?? [];
    expect(posters.some(poster => poster.includes('posterFit'))).toBe(true);
    expect(posters.join()).not.toContain('blur');
  });
});
