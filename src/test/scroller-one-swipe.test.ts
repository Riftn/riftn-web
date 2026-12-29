import { describe, expect, it } from 'vitest';
import { holdSlides } from '@/lib/stable-slides';
import { swipeStep } from '@/lib/swipe-step';

const slides = (...ids: string[]) => ids.map(id => ({ id, ...(id.startsWith('live') ? { live: {} } : {}) }));
const ids = (list: Array<{ id: string }>) => list.map(slide => slide.id).join(' ');

describe('swipeStep', () => {
  it('pages one way per release, by distance or by flick', () => {
    expect(swipeStep(-100, 0)).toBe(1);
    expect(swipeStep(100, 0)).toBe(-1);
    expect(swipeStep(-20, -900)).toBe(1);
    expect(swipeStep(20, 900)).toBe(-1);
    expect(swipeStep(-40, -50)).toBe(0);
  });
  it('stays put when the finger flicks back against its own pull', () => {
    expect(swipeStep(-200, 900)).toBe(0);
    expect(swipeStep(-40, 900)).toBe(0);
    expect(swipeStep(200, -900)).toBe(0);
  });
});

describe('holdSlides', () => {
  it('keeps watched posts, the one on screen and the next in place through a refresh', () => {
    const held = holdSlides(slides('a', 'b', 'c', 'd', 'e'), slides('d', 'x', 'a', 'e', 'c', 'b'), 'b');
    expect(ids(held)).toBe('a b c d x e');
  });
  it('takes the fresh order as it is before anything is on screen', () => {
    expect(ids(holdSlides([], slides('b', 'a'), null))).toBe('b a');
    expect(ids(holdSlides(slides('a'), slides('b', 'c'), 'gone'))).toBe('b c');
  });
  it('keeps an ended room only while it is on screen, and drops removed posts', () => {
    expect(ids(holdSlides(slides('a', 'live-1', 'b'), slides('a', 'b'), 'live-1'))).toBe('a live-1 b');
    expect(ids(holdSlides(slides('a', 'live-1', 'b'), slides('a', 'b'), 'a'))).toBe('a b');
    expect(ids(holdSlides(slides('a', 'b', 'c'), slides('a', 'c'), 'b'))).toBe('a c');
  });
  it('adds the next page at the end', () => {
    expect(ids(holdSlides(slides('a', 'b'), slides('a', 'b', 'c', 'd'), 'b'))).toBe('a b c d');
  });
});
