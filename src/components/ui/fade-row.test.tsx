import { createRef } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, render, screen } from '@testing-library/react';
import { FadeRow } from './fade-row';

const settle = () => act(async () => { await new Promise((done) => setTimeout(done, 40)); });

/** A 300 wide row of 100 wide chips, moved along by `scrolled`. */
const layOut = (chips: number, scrolled = 0) => {
  const spot = (left: number, width: number) => ({ left, width, right: left + width, top: 0, bottom: 30, height: 30, x: left, y: 0, toJSON: () => '' });
  vi.spyOn(HTMLElement.prototype, 'scrollWidth', 'get').mockReturnValue(chips * 100);
  vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(300);
  vi.spyOn(HTMLElement.prototype, 'scrollLeft', 'get').mockReturnValue(scrolled);
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
    if (this.tagName !== 'BUTTON') return spot(0, 300);
    return spot(Array.from(this.parentElement!.children).indexOf(this) * 100 - scrolled, 100);
  });
};

const row = (chips: number) => (
  <FadeRow role="tablist" className="flex overflow-x-auto">
    {Array.from({ length: chips }, (_, i) => <button key={i} type="button">{`chip ${i}`}</button>)}
  </FadeRow>
);
const mask = (i: number) => screen.getByText(`chip ${i}`).style.maskImage;

describe('FadeRow', () => {
  afterEach(() => vi.restoreAllMocks());

  it('dissolves the chip at the side that has more, never the row', async () => {
    layOut(5);
    render(row(5));
    await settle();
    expect(screen.getByRole('tablist').style.maskImage).toBe('');
    expect(mask(0)).toBe('');
    expect(mask(1)).toBe('');
    expect(mask(2)).toContain('#000 76px');
    expect(mask(3)).toBe('');
  });

  it('dissolves both sides in the middle', async () => {
    layOut(6, 150);
    render(row(6));
    await settle();
    expect(mask(1)).toContain('transparent 50px');
    expect(mask(2)).toBe('');
    expect(mask(4)).toContain('transparent 50px');
  });

  it('leaves a row that fits alone and hands its element out', async () => {
    layOut(3);
    const ref = createRef<HTMLDivElement>();
    render(<FadeRow ref={ref} role="tablist"><button type="button">chip 0</button></FadeRow>);
    await settle();
    expect(ref.current).toBe(screen.getByRole('tablist'));
    expect(mask(0)).toBe('');
  });
});
