import { useEffect, useRef, useState, useSyncExternalStore } from 'react';

/*
 * The phone bottom bar stays on screen over the Shorts viewer. While a viewer
 * docks it, the bar sits above the viewer, always shown, and the viewer keeps
 * its picture, caption, Follow and buttons above the bar. A press on the bar
 * closes the viewer before the bar does its own thing, so the bar never lands
 * on the clip behind it and the clip never takes the bar's taps.
 */
let docks = 0;
let hiddenDocks = 0;
const listeners = new Set<() => void>();
const pressListeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

export function useShortsNavBarHidden(): boolean {
  return useSyncExternalStore(
    (l) => { listeners.add(l); return () => { listeners.delete(l); }; },
    () => hiddenDocks > 0,
    () => false,
  );
}

export function useShortsNavBarDocked(): boolean {
  return useSyncExternalStore(
    (l) => { listeners.add(l); return () => { listeners.delete(l); }; },
    () => docks > 0,
    () => false,
  );
}

/** Called by the bottom bar before any of its buttons acts. */
export function notifyShortsNavBarPress(): void {
  if (docks > 0) pressListeners.forEach((l) => l());
}

const BAR_SELECTOR = '[data-bottom-nav]';

/**
 * Docks the bar while `enabled` and returns the room to leave for it at the
 * bottom of the viewer: the bar's full height, or 0 when this page has no bar.
 */
export function useDockShortsNavBar(enabled: boolean, onBarPress: () => void, hidden = false): number {
  // Reserve the same height while hidden so the current slide never resizes.
  useEffect(() => {
    if (!enabled || !hidden) return;
    hiddenDocks++;
    emit();
    return () => { hiddenDocks--; emit(); };
  }, [enabled, hidden]);
  const [space, setSpace] = useState(0);
  const pressRef = useRef(onBarPress);
  pressRef.current = onBarPress;

  useEffect(() => {
    if (!enabled) return;
    const onPress = () => pressRef.current();
    docks += 1;
    emit();
    pressListeners.add(onPress);
    return () => {
      pressListeners.delete(onPress);
      docks -= 1;
      emit();
    };
  }, [enabled]);

  useEffect(() => {
    if (!enabled) { setSpace(0); return; }
    const bar = document.querySelector<HTMLElement>(BAR_SELECTOR);
    if (!bar) { setSpace(0); return; }
    // offsetHeight ignores the slide-away transform, so a bar that was tucked
    // away by scrolling still reserves its real height as it slides back in.
    const measure = () => setSpace(bar.offsetHeight);
    measure();
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(measure);
    ro.observe(bar);
    return () => ro.disconnect();
  }, [enabled]);

  return space;
}
