import { useEffect, useReducer, useRef, useState, type MutableRefObject } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { warmBoost } from '@/lib/boost-warmup';

/** How long the first posts may wait for the boosted one. */
export const BOOST_HOLD_MS = 2500;
/** The same wait when last visit's posts are already here to show. */
export const SAVED_BOOST_HOLD_MS = 1000;
/** A saved list of boosts younger than this is not asked for again. */
const BOOST_FRESH_MS = 60_000;

/**
 * True while a feed that has its first posts should still show placeholders,
 * because the boosted post that goes on top of them is on its way. Happens at
 * most once per feed, and a slow or failed boost never holds it past the limit.
 */
export function useBoostHold(ready: boolean, waiting: boolean): boolean {
  const [open, setOpen] = useState(false);
  const limit = useRef(ready ? SAVED_BOOST_HOLD_MS : BOOST_HOLD_MS).current;
  const show = open || (ready && !waiting);

  useEffect(() => {
    if (show && !open) setOpen(true);
  }, [show, open]);

  useEffect(() => {
    if (!ready || open) return;
    const timer = setTimeout(() => setOpen(true), limit);
    return () => clearTimeout(timer);
  }, [ready, open, limit]);

  return ready && !show;
}

let checkedThisVisit = false;

/**
 * True while the boosts saved on the last visit are being checked, on the
 * first Home of a page load. The saved list is usually out of date, and the
 * new boost used to drop in on top of posts that were already on screen.
 */
export function useBoostCheck(enabled: boolean): boolean {
  const queryClient = useQueryClient();
  const [checking, setChecking] = useState(() => {
    if (!enabled || checkedThisVisit) return false;
    const at = queryClient.getQueryState(['superpowers', 'slots'])?.dataUpdatedAt ?? 0;
    return Date.now() - at >= BOOST_FRESH_MS;
  });
  useEffect(() => {
    checkedThisVisit = true;
    if (!checking) return;
    let left = false;
    warmBoost(queryClient).catch(() => {}).finally(() => { if (!left) setChecking(false); });
    return () => { left = true; };
    // Asked once, for the feed as it opened.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return checking;
}

/**
 * The boost in the top slot. It is settled when the feed opens: a boost that
 * starts, ends or takes its turn while someone is looking never moves the
 * posts under them. It takes the top on the next refresh (`round`) or while
 * the page is out of sight, and waits further down the feed until then.
 */
export function useSteadyBoost<T extends { tokenId: string | number }>(
  boosts: readonly T[], enabled: boolean, round: string | number, shown: MutableRefObject<boolean>,
): T | undefined {
  const held = useRef<{ round: string | number; top?: T } | null>(null);
  const [, redraw] = useReducer((n: number) => n + 1, 0);
  if (!enabled) held.current = null;
  else if (!held.current || !shown.current || held.current.round !== round) held.current = { round, top: boosts[0] };
  const top = held.current?.top;
  const waiting = enabled && String(top?.tokenId) !== String(boosts[0]?.tokenId);

  useEffect(() => {
    if (!waiting) return;
    const swap = () => {
      if (document.visibilityState !== 'hidden') return;
      held.current = null;
      redraw();
    };
    swap();
    document.addEventListener('visibilitychange', swap);
    return () => document.removeEventListener('visibilitychange', swap);
  }, [waiting]);

  return top;
}
