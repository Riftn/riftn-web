import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { beginPostLanding, holdPostLanding, preparePostLanding, runPostLanding, setPostLandingStyle, takePostLanding, type PostLandingStyle } from '@/lib/post-landing';

type Move = { element: Element; frames: Keyframe[] };
let moves: Move[];
let frames: FrameRequestCallback[];
let slot: HTMLElement;
let card: HTMLElement;
let list: HTMLElement;

const HEADER = 100;
const SLOT = 200;
const ROW = 300;
const landed = () => Promise.resolve();
const box = (top: number, height: number) => ({ top, bottom: top + height, height, left: 0, right: 400, width: 400 }) as DOMRect;
const slotHeight = () => (slot.style.height === '0px' ? 0 : SLOT);
const moved = (element: Element) => moves.filter(move => move.element === element);
const paint = () => frames.splice(0).forEach(run => run(0));

function land(style: PostLandingStyle) {
  setPostLandingStyle(style);
  preparePostLanding('7');
  beginPostLanding('7', null);
  runPostLanding(takePostLanding('7')!, card, slot);
}

/** A slot with the new card, then the feed: a long list of posts on a screen of 800. */
describe('a post of your own lands on Home', () => {
  beforeEach(() => {
    moves = [];
    frames = [];
    vi.stubGlobal('LayoutShift', class {});
    vi.stubGlobal('innerHeight', 800);
    vi.stubGlobal('requestAnimationFrame', (run: FrameRequestCallback) => frames.push(run));
    Element.prototype.animate = function (this: Element, keyframes: Keyframe[]) {
      moves.push({ element: this, frames: keyframes });
      return { cancel() {}, finished: Promise.resolve(), effect: null } as unknown as Animation;
    } as typeof Element.prototype.animate;
    slot = document.createElement('div');
    card = document.createElement('article');
    slot.append(card);
    list = document.createElement('div');
    list.append(...Array.from({ length: 5 }, () => document.createElement('article')));
    document.body.append(slot, list);
    slot.getBoundingClientRect = () => box(HEADER, slotHeight());
    card.getBoundingClientRect = () => box(HEADER, SLOT);
    list.getBoundingClientRect = () => box(HEADER + slotHeight(), 5 * ROW);
    Array.from(list.children).forEach((row, i) => { row.getBoundingClientRect = () => box(HEADER + slotHeight() + i * ROW, ROW); });
  });
  afterEach(() => {
    document.body.replaceChildren();
    document.documentElement.classList.remove('reduce-motion');
    localStorage.clear();
    delete (Element.prototype as Partial<Element>).animate;
    vi.unstubAllGlobals();
  });

  it.each<PostLandingStyle>(['ghost', 'drop', 'pill', 'morph'])('%s: the room opens at once and the posts on screen glide into place', async style => {
    land(style);
    expect(slot.style.height).toBe('0px');
    await landed();
    expect(slot.style.height).toBe('');
    expect(card.style.opacity).toBe('');
    const rows = Array.from(list.children);
    for (const row of rows.slice(0, 3)) {
      expect(moved(row).map(move => move.frames.map(frame => frame.transform))).toEqual([[`translateY(-${SLOT}px)`, 'translateY(0px)']]);
    }
    for (const row of rows.slice(3)) expect(moved(row)).toEqual([]);
    // Growing, or moving by `top`, is what counted as a jump in every frame.
    for (const move of moves.filter(({ element }) => slot.contains(element) || list.contains(element))) {
      for (const frame of move.frames) expect(Object.keys(frame)).not.toEqual(expect.arrayContaining(['height']));
    }
    for (const move of moves) for (const frame of move.frames) expect(frame).not.toHaveProperty('top');
  });

  it('hides the box around the posts for the frame it moves in, never the posts', async () => {
    const quiet = list.children[4] as HTMLElement;
    quiet.style.visibility = 'hidden';
    land('ghost');
    await landed();
    expect(list.style.visibility).toBe('hidden');
    expect(getComputedStyle(list.children[0]).visibility).toBe('visible');
    expect(quiet.style.visibility).toBe('hidden');
    paint();
    expect(list.style.visibility).toBe('hidden');
    paint();
    expect(list.style.visibility).toBe('');
    expect((list.children[0] as HTMLElement).style.visibility).toBe('');
    expect(quiet.style.visibility).toBe('hidden');
  });

  it('is simply there for a reader who wants less motion', () => {
    document.documentElement.classList.add('reduce-motion');
    holdPostLanding(card, slot);
    land('drop');
    expect(slot.style.height).toBe('');
    expect(card.style.opacity).toBe('');
    expect(moves).toEqual([]);
  });
});
