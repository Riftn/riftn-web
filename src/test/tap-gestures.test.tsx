import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { act, createElement } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useTapGestures } from '@/hooks/use-tap-gestures';
import { setDoubleTapReaction } from '@/lib/double-tap-reaction';
import { TapReactionBurst } from '@/components/app/cards/TapReactionBurst';
import {
  DOUBLE_TAP_LIKE_EVENT,
  emitTapReactionFeedback,
  OPEN_REACTIONS_EVENT,
  TAP_REACTION_FEEDBACK_EVENT,
  type DoubleTapLikeEventDetail,
} from '@/lib/tap-reactions';

/**
 * The tap ladder: double 👍, triple ❤️, hold for the tray.
 *
 * Every rung shares one pointer stream with a scroll, a carousel drag and a
 * vertical swipe, so most of what matters here is what the gesture DOESN'T
 * claim. Driven with real PointerEvents rather than a component so the timing
 * is exercised directly.
 */
(globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT: boolean })
  .IS_REACT_ACT_ENVIRONMENT = true;

function mountGesture(options: Parameters<typeof useTapGestures>[0]) {
  const host = document.createElement('div');
  document.body.appendChild(host);
  const handlers = { current: null as ReturnType<typeof useTapGestures> | null };
  function Probe() {
    handlers.current = useTapGestures(options);
    return null;
  }
  const root = createRoot(host);
  act(() => root.render(createElement(Probe)));
  return handlers;
}

/** The subset of a React PointerEvent the hook actually reads. */
function pointer(x: number, y: number, id = 1) {
  return { clientX: x, clientY: y, pointerId: id } as unknown as React.PointerEvent;
}

function controlPointer(target: HTMLElement, x = 50, y = 50, id = 1) {
  return { clientX: x, clientY: y, pointerId: id, target } as unknown as React.PointerEvent;
}

function tapAt(h: ReturnType<typeof mountGesture>, x = 50, y = 50, id = 1) {
  act(() => {
    h.current!.onPointerDown(pointer(x, y, id));
    h.current!.onPointerUp(pointer(x, y, id));
  });
}

let casts: DoubleTapLikeEventDetail[];
let feedback: DoubleTapLikeEventDetail[];
let opens: string[];
let onCast: EventListener;
let onFeedback: EventListener;
let onOpen: EventListener;

beforeEach(() => {
  vi.useFakeTimers();
  casts = [];
  feedback = [];
  opens = [];
  onCast = (e) => casts.push((e as CustomEvent<DoubleTapLikeEventDetail>).detail);
  onFeedback = (e) => feedback.push((e as CustomEvent<DoubleTapLikeEventDetail>).detail);
  onOpen = (e) => opens.push((e as CustomEvent<{ postId: string }>).detail.postId);
  window.addEventListener(DOUBLE_TAP_LIKE_EVENT, onCast);
  window.addEventListener(TAP_REACTION_FEEDBACK_EVENT, onFeedback);
  window.addEventListener(OPEN_REACTIONS_EVENT, onOpen);
});

afterEach(() => {
  // These are window listeners: without removal they accumulate across cases
  // and every later assertion counts the earlier tests' events too.
  window.removeEventListener(DOUBLE_TAP_LIKE_EVENT, onCast);
  window.removeEventListener(TAP_REACTION_FEEDBACK_EVENT, onFeedback);
  window.removeEventListener(OPEN_REACTIONS_EVENT, onOpen);
  vi.useRealTimers();
  document.body.innerHTML = '';
});

describe('the tap ladder', () => {
  it('anchors feedback to the video even when the feed is offset and scaled', () => {
    const layer = document.createElement('div');
    document.body.appendChild(layer);
    Object.defineProperties(layer, { clientWidth: { value: 400 }, clientHeight: { value: 150 } });
    vi.spyOn(layer, 'getBoundingClientRect').mockReturnValue({
      x: 500, y: 300, left: 500, top: 300, width: 200, height: 75,
      right: 700, bottom: 375, toJSON: () => ({}),
    });
    const h = mountGesture({ postId: '7', feedbackLayer: { current: layer } });
    tapAt(h, 620, 310);
    tapAt(h, 620, 310);
    const burst = layer.querySelector<HTMLElement>('[data-tap-reaction-burst]')!;
    expect(burst.style.position).toBe('absolute');
    expect(burst.style.left).toBe('240px');
    expect(burst.style.top).toBe('75px');
    expect(document.querySelectorAll('[data-tap-reaction-burst]')).toHaveLength(1);
  });

  it('opens navigable text on release without reserving central multi-taps', () => {
    const onSingleTap = vi.fn();
    const h = mountGesture({ postId: '7', singleTapOnly: true, enableLongPress: false, onSingleTap });
    tapAt(h);
    expect(onSingleTap).toHaveBeenCalledTimes(1);
    act(() => void vi.advanceTimersByTime(80));
    tapAt(h);
    expect(onSingleTap).toHaveBeenCalledTimes(2);
    act(() => void vi.advanceTimersByTime(500));
    expect(casts).toEqual([]);
  });

  it('lets a finger double tap navigable text to like it, while a mouse still opens at once', () => {
    const onSingleTap = vi.fn();
    const h = mountGesture({ postId: '7', singleTapOnly: true, touchLadder: true, enableLongPress: false, onSingleTap });
    const finger = (x: number, y: number) => ({ clientX: x, clientY: y, pointerId: 1, pointerType: 'touch' }) as unknown as React.PointerEvent;
    act(() => { h.current!.onPointerDown(finger(50, 50)); h.current!.onPointerUp(finger(50, 50)); });
    act(() => void vi.advanceTimersByTime(80));
    act(() => { h.current!.onPointerDown(finger(52, 51)); h.current!.onPointerUp(finger(52, 51)); });
    act(() => void vi.advanceTimersByTime(500));
    expect(onSingleTap).not.toHaveBeenCalled();
    // A finger sends the preferred reaction, the heart until one is picked.
    expect(casts.map((c) => c.reaction)).toEqual(['love']);
    expect(casts[0].preferred).toBe(true);

    // A single finger tap still opens, after the double-tap window.
    act(() => { h.current!.onPointerDown(finger(50, 50)); h.current!.onPointerUp(finger(50, 50)); });
    expect(onSingleTap).not.toHaveBeenCalled();
    act(() => void vi.advanceTimersByTime(400));
    expect(onSingleTap).toHaveBeenCalledTimes(1);

    // A mouse click is unchanged: it opens on release.
    const mouse = { clientX: 50, clientY: 50, pointerId: 2, pointerType: 'mouse', button: 0 } as unknown as React.PointerEvent;
    act(() => { h.current!.onPointerDown(mouse); h.current!.onPointerUp(mouse); });
    expect(onSingleTap).toHaveBeenCalledTimes(2);
  });

  it('lets a finger double tap anywhere on a photo, not only the middle', () => {
    const onSingleTap = vi.fn();
    const h = mountGesture({ postId: '8', reactionArea: 'center', onSingleTap });
    const edge = { clientX: 3, clientY: 3, pointerId: 1, pointerType: 'touch', currentTarget: { getBoundingClientRect: () => ({ left: 0, top: 0, width: 300, height: 300 }) } } as unknown as React.PointerEvent;
    act(() => { h.current!.onPointerDown(edge); h.current!.onPointerUp(edge); });
    act(() => void vi.advanceTimersByTime(80));
    act(() => { h.current!.onPointerDown(edge); h.current!.onPointerUp(edge); });
    act(() => void vi.advanceTimersByTime(500));
    expect(onSingleTap).not.toHaveBeenCalled();
    expect(casts).toHaveLength(1);
  });

  it('keeps scroll, cancel and controls excluded from immediate text opening', () => {
    const onSingleTap = vi.fn();
    const h = mountGesture({ postId: '7', singleTapOnly: true, enableLongPress: false, onSingleTap });
    act(() => {
      h.current!.onPointerDown(pointer(50, 50));
      h.current!.onPointerUp(pointer(50, 100));
      h.current!.onPointerDown(pointer(50, 50));
      h.current!.onPointerCancel();
      h.current!.onPointerUp(pointer(50, 50));
      const button = document.createElement('button');
      h.current!.onPointerDown(controlPointer(button));
      h.current!.onPointerUp(controlPointer(button));
    });
    expect(onSingleTap).not.toHaveBeenCalled();
  });

  it('sends a single tap through, not a reaction', () => {
    const onSingleTap = vi.fn();
    const h = mountGesture({ postId: '7', onSingleTap });

    tapAt(h);
    expect(onSingleTap).not.toHaveBeenCalled(); // held back for a possible second

    act(() => void vi.advanceTimersByTime(360));
    expect(onSingleTap).toHaveBeenCalledTimes(1);
    expect(casts).toEqual([]);
  });

  it('shows two mirrored Shorts hearts for one double-tap action', () => {
    const h = mountGesture({ postId: '7', shortsDoubleTap: true });
    tapAt(h);
    tapAt(h);
    const hearts = document.querySelectorAll<SVGElement>('[data-tap-reaction-burst] svg');
    expect(hearts).toHaveLength(2);
    const angles = Array.from(hearts, heart => parseFloat(heart.style.getPropertyValue('--tilt')));
    expect([15, 30, 45]).toContain(Math.abs(angles[0]));
    expect(angles[1]).toBe(-angles[0]);
    act(() => void vi.advanceTimersByTime(1600));
    expect(document.querySelector('[data-tap-reaction-burst]')).toBeNull();
    expect(casts.map(c => c.reaction)).toEqual(['love']);
  });

  it('draws the same pair in the Shorts fallback without casting a vote', () => {
    const root = createRoot(document.createElement('div'));
    act(() => root.render(createElement(TapReactionBurst, { postId: '7' })));
    act(() => {
      window.dispatchEvent(new CustomEvent(TAP_REACTION_FEEDBACK_EVENT, {
        detail: { postId: '7', reaction: 'love', heartPair: true },
      }));
    });
    expect(document.querySelectorAll('[data-tap-reaction-burst] svg.riftn-heart')).toHaveLength(2);
    expect(casts).toHaveLength(0);
    act(() => root.unmount());
  });

  it('likes on a double tap and cancels the single tap', () => {
    const onSingleTap = vi.fn();
    const h = mountGesture({ postId: '7', onSingleTap });

    tapAt(h);
    act(() => void vi.advanceTimersByTime(80));
    tapAt(h);

    // The heart button fills with the tap, not after a wait.
    expect(casts.map((c) => c.reaction)).toEqual(['love']);
    expect(feedback.map((item) => item.reaction)).toEqual(['love']);
    act(() => void vi.advanceTimersByTime(860));
    expect(casts).toHaveLength(1);
    expect(onSingleTap).not.toHaveBeenCalled();
  });

  it('holds a picked reaction briefly so a third tap can replace it', () => {
    setDoubleTapReaction('hot');
    try {
      const h = mountGesture({ postId: '7' });
      tapAt(h);
      act(() => void vi.advanceTimersByTime(80));
      tapAt(h);
      expect(casts).toHaveLength(0);
      expect(feedback.map((item) => item.reaction)).toEqual(['hot']);
      act(() => void vi.advanceTimersByTime(359));
      expect(casts).toHaveLength(0);
      act(() => void vi.advanceTimersByTime(1));
      expect(casts.map((c) => c.reaction)).toEqual(['hot']);

      tapAt(h); tapAt(h); tapAt(h);
      act(() => void vi.advanceTimersByTime(500));
      expect(casts.map((c) => c.reaction)).toEqual(['hot', 'love']);
    } finally {
      setDoubleTapReaction('love');
    }
  });

  it('casts only love on a third tap', () => {
    const h = mountGesture({ postId: '7' });

    tapAt(h);
    act(() => void vi.advanceTimersByTime(80));
    tapAt(h);
    act(() => void vi.advanceTimersByTime(80));
    tapAt(h);

    expect(casts.map((c) => c.reaction)).toEqual(['love']);
    expect(feedback.map((item) => item.reaction)).toEqual(['love']);
    act(() => void vi.advanceTimersByTime(500));
    expect(casts.map((c) => c.reaction)).toEqual(['love']);
  });

  it('recognises a deliberate desktop triple-click cadence', () => {
    const h = mountGesture({ postId: '7' });

    tapAt(h);
    act(() => void vi.advanceTimersByTime(315));
    tapAt(h);
    act(() => void vi.advanceTimersByTime(315));
    tapAt(h);

    expect(feedback.map((item) => item.reaction)).toEqual(['love']);
    expect(casts.map((item) => item.reaction)).toEqual(['love']);
  });

  it('renders tap-two feedback immediately and replaces it on tap three', () => {
    const burstHost = document.createElement('div');
    document.body.appendChild(burstHost);
    const burstRoot = createRoot(burstHost);
    act(() => burstRoot.render(createElement(TapReactionBurst, { postId: '7' })));
    const h = mountGesture({ postId: '7' });

    tapAt(h);
    act(() => void vi.advanceTimersByTime(80));
    tapAt(h);

    expect(casts).toHaveLength(1);
    expect(document.querySelector('[data-tap-reaction-burst="love"] .dehub-tap-reaction-main')).not.toBeNull();

    act(() => void vi.advanceTimersByTime(80));
    tapAt(h);

    expect(document.querySelector('[data-tap-reaction-burst="like"]')).toBeNull();
    expect(document.querySelector('[data-tap-reaction-burst="love"] .dehub-tap-reaction-main')).not.toBeNull();
    expect(document.querySelectorAll('[data-tap-reaction-burst="love"]')).toHaveLength(1);
    expect(casts.map((item) => item.reaction)).toEqual(['love']);
    act(() => burstRoot.unmount());
  });

  it('renders feedback even when the browser event bridge is unavailable', () => {
    const burstHost = document.createElement('div');
    document.body.appendChild(burstHost);
    const burstRoot = createRoot(burstHost);
    act(() => burstRoot.render(createElement(TapReactionBurst, { postId: '7' })));
    const dispatch = vi.spyOn(window, 'dispatchEvent').mockImplementation(() => {
      throw new Error('event bridge unavailable');
    });

    act(() => emitTapReactionFeedback('7', 'love', { x: 60, y: 70 }));

    expect(document.querySelector('[data-tap-reaction-burst="love"] .dehub-tap-reaction-main')).not.toBeNull();
    dispatch.mockRestore();
    act(() => burstRoot.unmount());
  });

  it('keeps the visible Love burst mounted long enough to paint over video', () => {
    const burstHost = document.createElement('div');
    document.body.appendChild(burstHost);
    const burstRoot = createRoot(burstHost);
    act(() => burstRoot.render(createElement(TapReactionBurst, { postId: '7' })));

    act(() => emitTapReactionFeedback('7', 'love', { x: 60, y: 70 }));
    expect(document.querySelector('[data-tap-reaction-burst="love"]')).not.toBeNull();

    act(() => void vi.advanceTimersByTime(1200));
    expect(document.querySelector('[data-tap-reaction-burst="love"]')).not.toBeNull();

    act(() => void vi.advanceTimersByTime(360));
    expect(document.querySelector('[data-tap-reaction-burst="love"]')).toBeNull();
    act(() => burstRoot.unmount());
  });

  it('fires a reversible single tap instantly, with no wait at all', () => {
    // Instagram has no delay because a feed photo has no single-tap action to
    // hold back. Shorts does have one — play/pause — but it is a toggle, so it
    // can act now and be taken back if a second tap turns up.
    const onSingleTap = vi.fn();
    const onUndoSingleTap = vi.fn();
    const h = mountGesture({ postId: '7', onSingleTap, onUndoSingleTap });

    tapAt(h);
    expect(onSingleTap).toHaveBeenCalledTimes(1); // no timers advanced
    expect(onUndoSingleTap).not.toHaveBeenCalled();
  });

  it('takes the reversible tap back when a second tap arrives, and still likes', () => {
    const onSingleTap = vi.fn();
    const onUndoSingleTap = vi.fn();
    const h = mountGesture({ postId: '7', onSingleTap, onUndoSingleTap });

    tapAt(h);
    act(() => void vi.advanceTimersByTime(80));
    tapAt(h);

    expect(onSingleTap).toHaveBeenCalledTimes(1);
    expect(onUndoSingleTap).toHaveBeenCalledTimes(1);
    act(() => void vi.advanceTimersByTime(360));
    expect(casts.map((c) => c.reaction)).toEqual(['love']);
  });

  it('does not undo twice when the gesture runs on to a third tap', () => {
    // The love upgrade must not re-toggle play/pause a second time.
    const onUndoSingleTap = vi.fn();
    const h = mountGesture({ postId: '7', onSingleTap: vi.fn(), onUndoSingleTap });

    tapAt(h);
    act(() => void vi.advanceTimersByTime(80));
    tapAt(h);
    act(() => void vi.advanceTimersByTime(80));
    tapAt(h);

    expect(onUndoSingleTap).toHaveBeenCalledTimes(1);
    expect(casts.map((c) => c.reaction)).toEqual(['love']);
  });

  it('leaves a lone reversible tap standing', () => {
    const onSingleTap = vi.fn();
    const onUndoSingleTap = vi.fn();
    const h = mountGesture({ postId: '7', onSingleTap, onUndoSingleTap });

    tapAt(h);
    act(() => void vi.advanceTimersByTime(500));

    expect(onSingleTap).toHaveBeenCalledTimes(1);
    expect(onUndoSingleTap).not.toHaveBeenCalled();
  });

  it('starts a fresh gesture once the window lapses', () => {
    const onSingleTap = vi.fn();
    const h = mountGesture({ postId: '7', onSingleTap });

    tapAt(h);
    act(() => void vi.advanceTimersByTime(400)); // window closed, single fired
    tapAt(h);
    act(() => void vi.advanceTimersByTime(400));

    expect(onSingleTap).toHaveBeenCalledTimes(2);
    expect(casts).toEqual([]);
  });

  it('reports where the tap landed so the burst can start there', () => {
    const h = mountGesture({ postId: '7' });
    tapAt(h, 120, 240);
    act(() => void vi.advanceTimersByTime(80));
    tapAt(h, 122, 241);

    expect(feedback[0]).toMatchObject({ postId: '7', x: 122, y: 241 });
    act(() => void vi.advanceTimersByTime(360));
    expect(casts[0]).toMatchObject({ postId: '7', x: 122, y: 241 });
  });

  it('opens the reaction tray on a hold', () => {
    const onSingleTap = vi.fn();
    const h = mountGesture({ postId: '7', onSingleTap });

    act(() => h.current!.onPointerDown(pointer(50, 50)));
    act(() => void vi.advanceTimersByTime(450));
    expect(opens).toEqual(['7']);

    // The release that ends the hold must not also count as a tap.
    act(() => h.current!.onPointerUp(pointer(50, 50)));
    act(() => void vi.advanceTimersByTime(500));
    expect(onSingleTap).not.toHaveBeenCalled();
    expect(casts).toEqual([]);
  });

  it('does not open the tray when the finger lifts before the hold completes', () => {
    const h = mountGesture({ postId: '7' });
    act(() => h.current!.onPointerDown(pointer(50, 50)));
    act(() => void vi.advanceTimersByTime(200));
    act(() => h.current!.onPointerUp(pointer(50, 50)));
    act(() => void vi.advanceTimersByTime(500));
    expect(opens).toEqual([]);
  });
});

describe('what the ladder refuses to claim', () => {
  it('leaves nested video controls and the seek slider fully interactive', () => {
    const onSingleTap = vi.fn();
    const h = mountGesture({ postId: '7', onSingleTap, onUndoSingleTap: vi.fn() });
    const slider = document.createElement('input');
    slider.type = 'range';

    act(() => {
      h.current!.onPointerDown(controlPointer(slider));
      h.current!.onPointerUp(controlPointer(slider));
    });
    act(() => void vi.advanceTimersByTime(500));

    expect(onSingleTap).not.toHaveBeenCalled();
    expect(casts).toEqual([]);
  });

  it('abandons the gesture once the finger travels — that is a scroll', () => {
    // The shorts carousel drags vertically on this same element.
    const onSingleTap = vi.fn();
    const h = mountGesture({ postId: '7', onSingleTap });

    act(() => {
      h.current!.onPointerDown(pointer(50, 50));
      h.current!.onPointerMove(pointer(50, 140));
      h.current!.onPointerUp(pointer(50, 140));
    });
    act(() => void vi.advanceTimersByTime(500));

    expect(onSingleTap).not.toHaveBeenCalled();
    expect(casts).toEqual([]);
  });

  it('refuses a flick even when the browser coalesces away pointermove', () => {
    const onSingleTap = vi.fn();
    const h = mountGesture({ postId: '7', onSingleTap });

    act(() => {
      h.current!.onPointerDown(pointer(50, 50));
      h.current!.onPointerUp(pointer(50, 140));
    });
    act(() => void vi.advanceTimersByTime(500));

    expect(onSingleTap).not.toHaveBeenCalled();
    expect(casts).toEqual([]);
  });

  it('cancels a pending hold when the finger starts moving', () => {
    const h = mountGesture({ postId: '7' });
    act(() => h.current!.onPointerDown(pointer(50, 50)));
    act(() => void vi.advanceTimersByTime(200));
    act(() => h.current!.onPointerMove(pointer(50, 200)));
    act(() => void vi.advanceTimersByTime(400));
    expect(opens).toEqual([]);
  });

  it('tolerates a little jitter without losing the tap', () => {
    // A finger never lands perfectly still.
    const onSingleTap = vi.fn();
    const h = mountGesture({ postId: '7', onSingleTap });
    act(() => {
      h.current!.onPointerDown(pointer(50, 50));
      h.current!.onPointerMove(pointer(53, 52));
      h.current!.onPointerUp(pointer(53, 52));
    });
    act(() => void vi.advanceTimersByTime(400));
    expect(onSingleTap).toHaveBeenCalledTimes(1);
  });

  it('tolerates realistic thumb jitter on a phone', () => {
    const onSingleTap = vi.fn();
    const h = mountGesture({ postId: '7', onSingleTap });
    act(() => {
      h.current!.onPointerDown(pointer(50, 50));
      h.current!.onPointerMove(pointer(61, 57));
      h.current!.onPointerUp(pointer(61, 57));
    });
    act(() => void vi.advanceTimersByTime(400));
    expect(onSingleTap).toHaveBeenCalledTimes(1);
  });

  it('ignores a second finger', () => {
    const h = mountGesture({ postId: '7' });
    act(() => h.current!.onPointerDown(pointer(50, 50, 1)));
    act(() => h.current!.onPointerDown(pointer(90, 90, 2)));
    act(() => h.current!.onPointerUp(pointer(90, 90, 2)));
    act(() => void vi.advanceTimersByTime(500));
    expect(casts).toEqual([]);
  });

  it('drops everything on pointercancel', () => {
    const onSingleTap = vi.fn();
    const h = mountGesture({ postId: '7', onSingleTap });
    act(() => h.current!.onPointerDown(pointer(50, 50)));
    act(() => h.current!.onPointerCancel());
    act(() => void vi.advanceTimersByTime(500));
    expect(onSingleTap).not.toHaveBeenCalled();
    expect(opens).toEqual([]);
  });

  it('passes single taps straight through when disabled, with no delay', () => {
    // The immersive player keeps its own double-tap for seek, so it opts out.
    const onSingleTap = vi.fn();
    const h = mountGesture({ postId: '7', onSingleTap, disabled: true });
    tapAt(h);
    expect(onSingleTap).toHaveBeenCalledTimes(1);
    expect(casts).toEqual([]);
  });

  it('emits nothing without a post id', () => {
    const h = mountGesture({ postId: undefined });
    tapAt(h);
    act(() => void vi.advanceTimersByTime(80));
    tapAt(h);
    expect(casts).toEqual([]);
  });

  it('can have the hold disabled on its own', () => {
    const h = mountGesture({ postId: '7', enableLongPress: false });
    act(() => h.current!.onPointerDown(pointer(50, 50)));
    act(() => void vi.advanceTimersByTime(600));
    expect(opens).toEqual([]);
  });
});

describe('surfaces are wired consistently', () => {
  const read = (p: string) => readFileSync(resolve(__dirname, '..', p), 'utf8');
  const ACTION_BAR = read('components/app/cards/ActionBar.tsx');
  const VIDEO_CARD = read('components/app/cards/VideoCard.tsx');
  const SHORTS = read('components/app/cards/ShortsViewer.tsx');
  const SLIDE = read('components/app/cards/VideoSlide.tsx');
  const POST = read('components/app/cards/PostCard.tsx');
  const IMAGE_CARD = read('components/app/cards/ImageCard.tsx');
  const BURST = read('components/app/cards/TapReactionBurst.tsx');

  it('never lets a gesture clear a reaction the viewer already holds', () => {
    // handleReaction reads a repeat as "toggle off", so casting blind would let
    // a stray double-tap silently remove a like. Both listeners must guard.
    for (const [name, src] of [['ActionBar', ACTION_BAR], ['ShortsViewer', SHORTS]] as const) {
      expect(src, name).toContain('if (myReaction === reaction) return;');
      expect(src, name).toContain("if (reaction === 'like' && isLiked) return;");
    }
  });

  it('draws immediate feedback independently from the delayed vote', () => {
    // The second tap must feel immediate even though persistence waits for a
    // possible third tap. Vote owners still guard repeats from toggling off.
    expect(BURST).toContain('subscribeTapReactionFeedback');
    expect(BURST).not.toContain('DOUBLE_TAP_LIKE_EVENT');
    for (const [name, src] of [['ActionBar', ACTION_BAR], ['ShortsViewer', SHORTS]] as const) {
      // ...and emits it below the guards, never above them.
      const guard = src.indexOf("if (reaction === 'like' && isLiked) return;");
      const cast = src.indexOf('emitTapReactionCast({');
      expect(guard, name).toBeGreaterThan(-1);
      expect(cast, name).toBeGreaterThan(guard);
    }
  });

  it('draws the burst over the card, not inside it', () => {
    // The love firework throws sparks ~130px out of the tap point and a feed
    // card is a rounded, clipped bento: drawn in place, every burst was sliced
    // against the card's edge, the image's corner radius, the media box's own
    // `overflow-hidden`, or the sticky nav above a short card. So the layer is
    // portalled to <body> in viewport coordinates — nothing between the card
    // and the root can cut it, and it stays pointer-events-none up there.
    expect(BURST).toContain('createPortal(layer, document.body)');
    // ...and clips itself nowhere on the way. (Matched against the class lists
    // only: the comment above the portal names the trap it fixed.)
    expect(BURST.match(/className="[^"]*overflow-hidden[^"]*"/)).toBeNull();
  });

  it('uses the reaction ladder in the immersive video player too', () => {
    expect(VIDEO_CARD).toContain('disabled: hideActions || !!video.isAudio || isContentGated');
    expect(VIDEO_CARD).toContain('onSingleTap: feedPreview ? openPost : isImmersive ? () =>');
    expect(VIDEO_CARD).toContain('onUndoSingleTap: isImmersive ? handlePlayClick : undefined');
    expect(VIDEO_CARD).not.toContain('handleDoubleTapSeek');
    expect(VIDEO_CARD).not.toContain('lastTapRef');
    expect(VIDEO_CARD).toContain('{!hideActions && !video.isAudio && (');
  });

  it('gives shorts its own listener, since it renders no ActionBar', () => {
    expect(SHORTS).toContain('DOUBLE_TAP_LIKE_EVENT');
    expect(SHORTS).toContain('OPEN_REACTIONS_EVENT');
  });

  it('never reverses a play/pause that never happened', () => {
    // togglePlayPause returns early when a tap is really a chrome-restore, or
    // mid-transition. Undoing blind there would pause a playing short.
    expect(SHORTS).toContain('lastToggleTookEffect');
    expect(SHORTS).toContain('if (!lastToggleTookEffect.current) return;');
  });

  it('keeps text navigation on its own pointer surface', () => {
    // Text opens immediately; media keeps the multi-tap ladder.
    expect(POST).toContain('const tapGestures = useTapGestures({');
    expect(POST).toMatch(/useTapGestures\(\{[^}]*reactionArea: 'center'[^}]*onSingleTap/s);
    // The body sits inside `data-no-navigate` and carries the ladder.
    expect(POST).toMatch(/data-no-navigate\s*\n\s*>\s*\n[\s\S]*?\{\.\.\.tapGestures\}/);

    // ...but the ladder stops at the body. It used to sit on the wrapper that
    // also holds the action bar, the shop board and the comments block, so
    // double-clicking to select a word in a comment cast a like and a
    // triple-click cast a love. Whatever carries tapGestures must close before
    // ActionBar, or that comes back.
    const ladderStart = POST.indexOf('{...tapGestures}');
    const ladderEnd = POST.indexOf('</div>', POST.indexOf('<FeedLinkPreviews'));
    const actionBar = POST.indexOf('<ActionBar');
    const comments = POST.indexOf('<CommentsWrapper');
    expect(ladderStart).toBeGreaterThan(-1);
    expect(actionBar).toBeGreaterThan(ladderEnd);
    expect(comments).toBeGreaterThan(ladderEnd);
  });

  it('leaves a hold on post text alone, so it can still be selected', () => {
    // A long press on text is how you select it; taking that over would cost
    // copy/paste on every text post. The tray is still on the ActionBar thumb.
    expect(POST).toMatch(/useTapGestures\(\{[\s\S]*?enableLongPress: false/);
  });

  it('carries no second mute control on the text post header', () => {
    // The ✕ fired the same handleMuteAuthor the ⋯ menu already calls, and no
    // other card had one.
    expect(POST).not.toContain('aria-label="Mute this account"');
  });

  it('keeps muting reachable from the menu on all three cards', () => {
    for (const [name, src] of [
      ['PostCard', POST],
      ['VideoCard', VIDEO_CARD],
      ['ImageCard', IMAGE_CARD],
    ] as const) {
      expect(src, name).toContain("postOptions.blockCreator");
    }
  });

  it('keeps tap-to-pause instant on shorts', () => {
    // The whole point of the undo path: no 260ms wait on the primary gesture.
    expect(SLIDE).toContain('onUndoSingleTap: () => (onTapUndo ?? onTap)?.()');
  });

  it('stays off a gated card, where there is nothing to react to yet', () => {
    // TapReactionBurst sits inside VideoCard's !isContentGated block, so a
    // PPV / holdings-locked / mature-gated card would take the gesture and
    // show nothing back. ImageCard already opts out by construction.
    expect(VIDEO_CARD).toContain('|| isContentGated,');
  });
});



describe('central feed reaction area', () => {
  const surfacePointer = (x: number, y: number) => ({
    ...pointer(x, y),
    currentTarget: { getBoundingClientRect: () => ({ left: 10, top: 20, width: 200, height: 200 }) },
  }) as unknown as React.PointerEvent;
  function tap(h: ReturnType<typeof mountGesture>, x = 110, y = 120) {
    act(() => {
      h.current!.onPointerDown(surfacePointer(x, y));
      h.current!.onPointerUp(surfacePointer(x, y));
    });
  }

  it('opens immediately away from the center without scheduling a reaction', () => {
    const onSingleTap = vi.fn();
    const h = mountGesture({ postId: '7', reactionArea: 'center', onSingleTap });
    tap(h, 30, 120);
    expect(onSingleTap).toHaveBeenCalledTimes(1);
    act(() => void vi.advanceTimersByTime(1000));
    expect(onSingleTap).toHaveBeenCalledTimes(1);
    expect(casts).toEqual([]);
  });

  it('retains delayed single, double-like and triple-love only at the center', () => {
    const onSingleTap = vi.fn();
    const h = mountGesture({ postId: '7', reactionArea: 'center', onSingleTap });
    tap(h);
    expect(onSingleTap).not.toHaveBeenCalled();
    act(() => void vi.advanceTimersByTime(360));
    expect(onSingleTap).toHaveBeenCalledTimes(1);
    tap(h); tap(h);
    act(() => void vi.advanceTimersByTime(360));
    expect(casts.map(c => c.reaction)).toEqual(['love']);
    tap(h); tap(h); tap(h);
    expect(casts.map(c => c.reaction)).toEqual(['love', 'love']);
    expect(onSingleTap).toHaveBeenCalledTimes(1);
  });

  it('drops a pending central reaction when a later outer tap opens the post', () => {
    setDoubleTapReaction('hot');
    const onSingleTap = vi.fn();
    const h = mountGesture({ postId: '7', reactionArea: 'center', onSingleTap });
    tap(h); tap(h); tap(h, 30, 120);
    expect(onSingleTap).toHaveBeenCalledTimes(1);
    act(() => void vi.advanceTimersByTime(1000));
    expect(onSingleTap).toHaveBeenCalledTimes(1);
    expect(casts).toEqual([]);
    setDoubleTapReaction('love');
  });

  it('still rejects a scroll ending outside the center', () => {
    const onSingleTap = vi.fn();
    const h = mountGesture({ postId: '7', reactionArea: 'center', onSingleTap });
    act(() => {
      h.current!.onPointerDown(surfacePointer(30, 120));
      h.current!.onPointerUp(surfacePointer(30, 180));
    });
    act(() => void vi.advanceTimersByTime(1000));
    expect(onSingleTap).not.toHaveBeenCalled();
    expect(casts).toEqual([]);
  });
});
