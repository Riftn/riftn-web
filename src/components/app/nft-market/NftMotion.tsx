/**
 * A minted video or GIF moves on its card: once when it comes into view, then
 * again when the mouse is over the card or a finger rests on it. No sound.
 * It lies over the still picture, which is what shows the rest of the time.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { isGatedPost } from '@/lib/gated-post';
import { getNFTInfo } from '@/lib/api/dehub/feed';
import { buildVideoUrl } from '@/lib/media-url';
import { getMediaUrl } from '@/lib/api/dehub/core';
import { CARD_MOTION_MS, cardMotionOf, takeCardTurn } from '@/lib/market/card-motion';

const HOLD_MS = 1500;

export function NftMotion({ postTokenId }: { postTokenId: string }) {
  const rootRef = useRef<HTMLSpanElement>(null);
  const [inView, setInView] = useState(false);
  const [wanted, setWanted] = useState(false);
  const [on, setOn] = useState(false);
  const [drawn, setDrawn] = useState(false);
  const playedRef = useRef(false);

  const { data: motion } = useQuery({
    queryKey: ['nft-card-motion', postTokenId],
    enabled: inView,
    staleTime: 60 * 60_000,
    retry: false,
    queryFn: async () => {
      const post = await getNFTInfo(postTokenId);
      return cardMotionOf(post as never, isGatedPost(post as never), {
        video: buildVideoUrl,
        picture: (path) => getMediaUrl(path) ?? undefined,
      });
    },
  });

  const stop = useCallback(() => {
    setWanted(false);
    setOn(false);
    setDrawn(false);
  }, []);

  useEffect(() => {
    const root = rootRef.current;
    if (!root || typeof IntersectionObserver === 'undefined') return;
    const watch = new IntersectionObserver(([entry]) => setInView(entry.isIntersecting), { threshold: 0.6 });
    watch.observe(root);
    return () => watch.disconnect();
  }, []);

  // The first go, on its own. People who asked for less movement get it on hover only.
  useEffect(() => {
    if (!inView) {
      stop();
      return;
    }
    if (!motion || playedRef.current || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
    setWanted(true);
  }, [inView, motion, stop]);

  // Every go waits for room and ends by itself.
  useEffect(() => {
    if (!wanted || !motion) return;
    let timer = 0;
    const giveBack = takeCardTurn(() => {
      setOn(true);
      timer = window.setTimeout(stop, CARD_MOTION_MS);
    });
    return () => {
      window.clearTimeout(timer);
      giveBack();
    };
  }, [wanted, motion, stop]);

  useEffect(() => {
    const card = rootRef.current?.closest<HTMLElement>('[data-nft-card]');
    if (!card || !motion) return;
    let hold = 0;
    let held = false;
    const enter = (e: PointerEvent) => {
      if (e.pointerType !== 'touch') setWanted(true);
    };
    const leave = (e: PointerEvent) => {
      if (e.pointerType !== 'touch') stop();
    };
    const down = (e: PointerEvent) => {
      held = false;
      if (e.pointerType !== 'touch') return;
      hold = window.setTimeout(() => {
        held = true;
        setWanted(true);
      }, HOLD_MS);
    };
    const up = () => window.clearTimeout(hold);
    // The hold was for the card itself, so letting go does not open it.
    const click = (e: MouseEvent) => {
      if (!held) return;
      held = false;
      e.preventDefault();
      e.stopPropagation();
    };
    const menu = (e: Event) => {
      if (hold) e.preventDefault();
    };
    card.addEventListener('pointerenter', enter);
    card.addEventListener('pointerleave', leave);
    card.addEventListener('pointerdown', down);
    card.addEventListener('pointerup', up);
    card.addEventListener('pointercancel', up);
    card.addEventListener('click', click, true);
    card.addEventListener('contextmenu', menu);
    return () => {
      up();
      card.removeEventListener('pointerenter', enter);
      card.removeEventListener('pointerleave', leave);
      card.removeEventListener('pointerdown', down);
      card.removeEventListener('pointerup', up);
      card.removeEventListener('pointercancel', up);
      card.removeEventListener('click', click, true);
      card.removeEventListener('contextmenu', menu);
    };
  }, [motion, stop]);

  const shown = () => {
    playedRef.current = true;
    setDrawn(true);
  };
  const look = `absolute inset-0 h-full w-full object-cover transition-opacity duration-200 ${drawn ? 'opacity-100' : 'opacity-0'}`;
  return (
    <span ref={rootRef} aria-hidden="true" className="pointer-events-none absolute inset-0">
      {on && motion?.kind === 'video' ? (
        <video src={motion.url} muted autoPlay playsInline disablePictureInPicture preload="auto" onPlaying={shown} onEnded={stop} onError={stop} className={look} />
      ) : null}
      {on && motion?.kind === 'gif' ? <img src={motion.url} alt="" onLoad={shown} onError={stop} className={look} /> : null}
    </span>
  );
}
