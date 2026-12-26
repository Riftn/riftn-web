/**
 * useTapGestures
 * ==============
 * The double / triple / hold ladder on a feed media surface. See
 * `lib/tap-reactions` for what each rung casts.
 *
 * **Pointer events, not click.** VideoCard's feed branch calls
 * `preventDefault()` on `touchend` to stop the tap becoming a navigation, which
 * also suppresses the synthesized click — a click-based handler there works
 * with a mouse and silently does nothing on a phone, which is the one platform
 * this gesture is for. Pointer events are not suppressed by that, and they
 * cover mouse and touch in one path.
 *
 * **Nothing here calls `preventDefault` or `stopPropagation`.** The shorts
 * carousel drags vertically on the same element, the images card runs an embla
 * carousel under it, and the feed has pull-to-refresh above it. Swallowing the
 * stream would break all three. Instead a pointer that travels more than
 * `MOVE_SLOP_PX` stops being a tap and is left entirely to those layers.
 */
import { swallowReleaseClick } from '@/lib/swallow-release-click';
import { useCallback, useEffect, useRef } from 'react';
import { isInTapReactionCenter } from '@/lib/tap-reaction-center';
import {
  emitOpenReactions,
  emitTapReaction,
  emitTapReactionFeedback,
} from '@/lib/tap-reactions';
import { getDoubleTapReaction } from '@/lib/double-tap-reaction';

/** How long after a tap another one still counts as part of the same gesture. */
// Desktop browsers commonly deliver a deliberate click cadence around 300ms
// (measured at 298-315ms in Chrome on the production feed). The old 260ms
// cutoff split an ordinary triple-click into three unrelated singles.
const TAP_WINDOW_MS = 360;

/**
 * A short grace period after tap two lets tap three replace the pending like
 * before anything is sent. This is deliberately shorter than the first tap
 * window: the single-tap action still needs comfortable disambiguation, while
 * reaction feedback should land as soon as the gesture is resolved.
 */
const REACTION_RESOLUTION_MS = 360;

/** Hold time before the reaction tray opens. Matches ActionBar's own thumb. */
const LONG_PRESS_MS = 400;

/** Hold time before a playing video runs at 2x (the app uses the same). */
const SPEED_HOLD_MS = 300;

/**
 * Travel that turns a press into a scroll/drag/swipe. Deliberately small: on a
 * carousel the competing gesture starts almost immediately, and a "tap" that
 * survived 20px of travel is usually a failed swipe rather than a tap.
 */
// 14px absorbs ordinary thumb jitter on high-density phone screens while
// remaining far below the travel of an intentional carousel swipe.
const MOVE_SLOP_PX = 14;

/** Controls nested inside the media own their pointer stream. In particular,
 * a range input bubbles pointer events to the video surface even though its
 * click is stopped, which previously made a seek also toggle playback. */
function isMediaControl(target: EventTarget | null) {
  return !!(target as HTMLElement | null)?.closest?.(
    'button, a, input, textarea, [role="button"], [data-video-controls]',
  );
}

export interface UseTapGesturesOptions {
  postId?: string | number;
  /** Feed posts reserve only their central area for multi-tap reactions. */
  reactionArea?: 'center' | 'surface';
  /** Use paired hearts only for a Shorts double tap, never a triple-tap upgrade. */
  shortsDoubleTap?: boolean;
  /** Keep feedback attached to a moving media surface. */
  feedbackLayer?: React.RefObject<HTMLElement | null>;
  /** Navigable text opens on release; multi-tap reactions belong to its media. */
  singleTapOnly?: boolean;
  /**
   * On a finger (not a mouse) the whole surface takes the double tap, even
   * where `singleTapOnly` or a `'center'` reaction area would hold a mouse
   * click to one action. Phones had double-tap-to-like only in the middle 40%
   * of a photo and nowhere on a feed video or a text post, so most double taps
   * opened the post instead. Desktop clicks keep their instant open.
   */
  touchLadder?: boolean;
  /**
   * The surface's own single-tap action. By default it is held back
   * `TAP_WINDOW_MS` so a second tap can overtake it — the price of telling one
   * tap from two on a surface where the first tap does something you cannot
   * take back (navigating, opening a viewer).
   */
  onSingleTap?: (event: React.PointerEvent) => void;
  /**
   * Undo for `onSingleTap`, and the way to avoid that delay entirely.
   *
   * Where the single tap is reversible — play/pause being the one that matters
   * — it fires IMMEDIATELY and this reverses it when a second tap turns out to
   * be coming. The video never visibly pauses, the like still registers, and
   * there is no input lag at all. Instagram avoids the same delay by giving a
   * feed photo no single-tap action to hold back; this is the version for a
   * surface that does have one.
   *
   * Only ever called once per gesture, on the second tap.
   */
  onUndoSingleTap?: () => void;
  /** Turn the whole ladder off; single taps still fire, immediately. */
  disabled?: boolean;
  /** Set false where a hold already means something else on this surface. */
  enableLongPress?: boolean;
  /**
   * A hold on a playing video speeds it up instead of opening reactions.
   * Return true when the hold was taken (the video was playing); false lets
   * the hold fall through to the reaction tray as before.
   */
  onHoldStart?: () => boolean;
  /** The finger or button that started a taken hold was released. */
  onHoldEnd?: () => void;
}

/**
 * A right or middle mouse button. Its release is not a tap: a right-click
 * opens the post menu and must not also open the post or like it.
 */
function isSecondaryButton(event: React.PointerEvent) {
  return event.pointerType === 'mouse' && event.button !== 0;
}

export function useTapGestures({
  postId,
  reactionArea = 'surface',
  feedbackLayer,
  shortsDoubleTap,
  singleTapOnly = false,
  touchLadder = false,
  onSingleTap,
  onUndoSingleTap,
  disabled,
  enableLongPress = true,
  onHoldStart,
  onHoldEnd,
}: UseTapGesturesOptions) {
  const id = postId != null && String(postId).length > 0 ? String(postId) : '';

  const tapTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const holdTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const taps = useRef(0);
  /** What tap two is showing, so tap three does not draw a second heart over it. */
  const pendingReaction = useRef<string | null>(null);
  /** Where and which pointer started the press, or null once it is disqualified. */
  const origin = useRef<{ x: number; y: number; id: number; central: boolean; single: boolean; finger?: boolean } | null>(null);
  /** A hold already acted, so the release that ends it must not also tap. */
  const held = useRef(false);
  /** A speed hold is running; lifting anywhere (even off the video) ends it. */
  const speedHold = useRef<(() => void) | null>(null);
  const holdCallbacks = useRef({ onHoldStart, onHoldEnd });
  holdCallbacks.current = { onHoldStart, onHoldEnd };

  const endSpeedHold = useCallback(() => {
    const stop = speedHold.current;
    speedHold.current = null;
    stop?.();
  }, []);
  useEffect(() => endSpeedHold, [endSpeedHold]);

  const clearTimers = useCallback(() => {
    if (tapTimer.current) {
      clearTimeout(tapTimer.current);
      tapTimer.current = null;
    }
    if (holdTimer.current) {
      clearTimeout(holdTimer.current);
      holdTimer.current = null;
    }
  }, []);

  useEffect(() => clearTimers, [clearTimers]);

  const reset = useCallback(() => {
    clearTimers();
    taps.current = 0;
    origin.current = null;
  }, [clearTimers]);

  const onPointerDown = useCallback(
    (event: React.PointerEvent) => {
      if (isMediaControl(event.target) || isSecondaryButton(event)) {
        reset();
        return;
      }
      endSpeedHold();
      if (holdCallbacks.current.onHoldStart && !singleTapOnly) {
        // The speed hold works even where reactions are off (gated or own
        // posts), so it arms before the reaction checks below.
        if (holdTimer.current) clearTimeout(holdTimer.current);
        const pointerId = event.pointerId;
        held.current = false;
        origin.current = origin.current ?? { x: event.clientX, y: event.clientY, id: pointerId, central: true, single: false };
        holdTimer.current = setTimeout(() => {
          holdTimer.current = null;
          if (holdCallbacks.current.onHoldStart?.()) {
            held.current = true;
            if (tapTimer.current) {
              clearTimeout(tapTimer.current);
              tapTimer.current = null;
            }
            taps.current = 0;
            const lift = (e: PointerEvent) => { if (e.pointerId === pointerId) endSpeedHold(); };
            window.addEventListener('pointerup', lift, true);
            window.addEventListener('pointercancel', lift, true);
            window.addEventListener('blur', endSpeedHold);
            speedHold.current = () => {
              window.removeEventListener('pointerup', lift, true);
              window.removeEventListener('pointercancel', lift, true);
              window.removeEventListener('blur', endSpeedHold);
              holdCallbacks.current.onHoldEnd?.();
            };
            return;
          }
          if (!enableLongPress || !id || disabled) return;
          held.current = true;
          if (tapTimer.current) {
            clearTimeout(tapTimer.current);
            tapTimer.current = null;
          }
          taps.current = 0;
          swallowReleaseClick();
          emitOpenReactions(id);
        }, SPEED_HOLD_MS);
      }
      if (!id || (disabled && !singleTapOnly)) return;
      // A second finger means a pinch or a two-finger scroll, never a tap.
      if (origin.current && origin.current.id !== event.pointerId) {
        reset();
        return;
      }
      held.current = false;
      const finger = event.pointerType === 'touch' || event.pointerType === 'pen';
      const single = singleTapOnly && !(touchLadder && finger && !disabled);
      // The middle-only rule is for a mouse: a finger can double tap anywhere.
      const rect = !single && !finger && reactionArea === 'center' ? event.currentTarget.getBoundingClientRect() : null;
      const central = !rect || isInTapReactionCenter(event.clientX - rect.left, event.clientY - rect.top, rect.width, rect.height);
      origin.current = { x: event.clientX, y: event.clientY, id: event.pointerId, central, single, finger };

      if (!enableLongPress || holdCallbacks.current.onHoldStart) return;
      if (holdTimer.current) clearTimeout(holdTimer.current);
      holdTimer.current = setTimeout(() => {
        holdTimer.current = null;
        held.current = true;
        // Drop any part-built tap gesture: the hold is what the user meant.
        if (tapTimer.current) {
          clearTimeout(tapTimer.current);
          tapTimer.current = null;
        }
        taps.current = 0;
        swallowReleaseClick();
        emitOpenReactions(id);
      }, LONG_PRESS_MS);
    },
    [disabled, id, enableLongPress, reactionArea, singleTapOnly, touchLadder, reset, endSpeedHold],
  );

  const onPointerMove = useCallback(
    (event: React.PointerEvent) => {
      const from = origin.current;
      if (!from || from.id !== event.pointerId) return;
      const travelled = Math.hypot(event.clientX - from.x, event.clientY - from.y);
      if (travelled <= MOVE_SLOP_PX) return;
      // Now a scroll, swipe or drag — hand it back to whoever owns those.
      origin.current = null;
      if (holdTimer.current) {
        clearTimeout(holdTimer.current);
        holdTimer.current = null;
      }
    },
    [],
  );

  const onPointerUp = useCallback(
    (event: React.PointerEvent) => {
      if (isMediaControl(event.target) || isSecondaryButton(event)) {
        reset();
        return;
      }
      if (holdTimer.current) {
        clearTimeout(holdTimer.current);
        holdTimer.current = null;
      }

      // The release that ends a hold is not a tap.
      if (held.current) {
        endSpeedHold();
        held.current = false;
        origin.current = null;
        return;
      }

      if (!id || (disabled && !singleTapOnly)) {
        onSingleTap?.(event);
        return;
      }

      if (held.current) {
        held.current = false;
        origin.current = null;
        return;
      }

      // Disqualified by travel, or belongs to a pointer we are not tracking.
      const from = origin.current;
      if (!from || from.id !== event.pointerId) {
        origin.current = null;
        return;
      }

      // Some Android WebViews coalesce the entire flick and deliver no
      // pointermove before pointerup. The release coordinates are the final
      // authority: travel still makes this a scroll even when the intermediate
      // event that normally disqualifies it never arrived.
      if (Math.hypot(event.clientX - from.x, event.clientY - from.y) > MOVE_SLOP_PX) {
        origin.current = null;
        return;
      }
      origin.current = null;

      // The rest of a feed post is an immediate open target. Crossing out
      // of the center also cancels a pending center gesture, so a later timer
      // cannot open or react to the post after navigation.
      if (from.single || !from.central) {
        reset();
        onSingleTap?.(event);
        return;
      }

      const point = { x: event.clientX, y: event.clientY };
      taps.current += 1;

      if (taps.current === 1) {
        if (onUndoSingleTap) {
          // Reversible: act now, take it back if a second tap arrives. No wait.
          onSingleTap?.(event);
          tapTimer.current = setTimeout(() => {
            tapTimer.current = null;
            taps.current = 0;
          }, TAP_WINDOW_MS);
          return;
        }
        // Irreversible: hold it back long enough for a second tap to overtake.
        tapTimer.current = setTimeout(() => {
          tapTimer.current = null;
          taps.current = 0;
          onSingleTap?.(event);
        }, TAP_WINDOW_MS);
        return;
      }

      if (taps.current === 2) {
        // Acknowledge tap two now. A love is already the top rung, so it is
        // cast with the tap and the heart button fills at once. Anything else
        // waits: tap three replaces it before persistence, so one gesture can
        // never create two votes or two notifications.
        if (tapTimer.current) clearTimeout(tapTimer.current);
        // Put back whatever the first tap did, now that it turned out to be
        // half of a double tap rather than a tap of its own.
        onUndoSingleTap?.();
        // Finger or mouse, a double tap sends the person's pick (the heart
        // unless they chose another in Settings).
        const preferred = !!from.finger;
        const reaction = getDoubleTapReaction();
        pendingReaction.current = reaction;
        emitTapReactionFeedback(id, reaction, point, feedbackLayer?.current, shortsDoubleTap);
        const atOnce = reaction === 'love';
        if (atOnce) emitTapReaction(id, reaction, point, preferred);
        tapTimer.current = setTimeout(() => {
          tapTimer.current = null;
          taps.current = 0;
          if (!atOnce) emitTapReaction(id, reaction, point, preferred);
        }, REACTION_RESOLUTION_MS);
        return;
      }

      // Third tap: cancel the uncommitted like and cast love by itself.
      if (tapTimer.current) clearTimeout(tapTimer.current);
      tapTimer.current = null;
      taps.current = 0;
      // Tap two already drew and cast the love: there is nothing to replace.
      const loved = pendingReaction.current === 'love';
      pendingReaction.current = null;
      if (loved) return;
      emitTapReactionFeedback(id, 'love', point, feedbackLayer?.current);
      emitTapReaction(id, 'love', point);
    },
    [disabled, id, feedbackLayer, shortsDoubleTap, singleTapOnly, onSingleTap, onUndoSingleTap, reset, endSpeedHold],
  );

  const onPointerCancel = useCallback(() => {
    held.current = false;
    endSpeedHold();
    reset();
  }, [reset, endSpeedHold]);

  return { onPointerDown, onPointerMove, onPointerUp, onPointerCancel, 'data-no-quick-actions': enableLongPress ? '' : undefined };
}
