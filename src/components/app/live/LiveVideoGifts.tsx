/**
 * Gifts on a live's video wherever it plays outside the live's own page: its
 * card in the feed, the row of lives, Stories.
 *
 * Everyone watching there sees the room's gifts on the picture, as they would
 * inside the live. A gift sent from that card plays here too, on the video it
 * was sent to, never over the whole window (playSentGift).
 */
import { useCallback, useEffect, useRef } from 'react';
import { useGiftAnimations, type IncomingGift } from '@/hooks/use-gift-animations';
import { useStreamGifts } from '@/hooks/use-stream-gifts';
import { useStreamOverlay } from '@/hooks/use-stream-overlay';
import { coinFlightPlan } from '@/lib/live/coin-flight';
import { warmGiftEngine } from '@/lib/live/gift-engine';
import { openLiveVideoStage, sentFromHere, shownShare } from '@/lib/live/sent-gifts';
import { hidesTipMessage, playsGift, showsPaidTipsOnly } from '@/lib/live-overlay/built-in';
import { GiftShow } from './GiftShow';

interface LiveVideoGiftsProps {
  streamId: string;
  /** Whose live it is: a gift paid to them from this tab plays here. */
  creatorId?: string;
  /** The video is in view and playing: the room's gifts are worth listening for. */
  watching: boolean;
  /** Nothing of the app covers the video (the live's own page opens over its card). */
  onTop: boolean;
  /** The video plays without sound: so do its gifts. */
  muted?: boolean;
}

export default function LiveVideoGifts({ streamId, creatorId, watching, onTop, muted = true }: LiveVideoGiftsProps) {
  const root = useRef<HTMLDivElement | null>(null);
  const { items, enqueue } = useGiftAnimations({ durationMs: (sent) => coinFlightPlan(sent).totalMs });
  // The creator's own alert decides what the room's gifts do here, as on the live's page.
  const { data: overlay } = useStreamOverlay(streamId, watching);
  const overlayRef = useRef(overlay);
  overlayRef.current = overlay;
  const onTopRef = useRef(onTop);
  onTopRef.current = onTop;

  const mutedRef = useRef(muted);
  mutedRef.current = muted;
  const volume = useCallback(() => (mutedRef.current || !onTopRef.current ? 0 : 1), []);

  useEffect(() => { if (watching) warmGiftEngine(); }, [watching]);

  // The sender's own gift always plays: with nothing on screen a paid gift reads as broken.
  useEffect(
    () => openLiveVideoStage(creatorId, { play: enqueue, shown: () => (onTopRef.current ? shownShare(root.current) : 0) }),
    [creatorId, enqueue],
  );

  const play = useCallback((gift: IncomingGift) => {
    const current = overlayRef.current;
    if (!playsGift(current, Number(gift.amount) || 0)) return;
    enqueue(hidesTipMessage(current) ? { ...gift, message: undefined } : gift);
  }, [enqueue]);
  /** Tips waiting to be paid, for a creator who only wants paid ones on screen. */
  const unpaid = useRef(new Map<string, IncomingGift>());
  useStreamGifts(
    streamId,
    watching,
    (gift) => {
      // This tab's own gift is already playing: the room's copy of it is not a second one.
      if (sentFromHere(gift.transactionHash)) return;
      if (showsPaidTipsOnly(overlayRef.current) && gift.transactionHash) {
        unpaid.current.set(gift.transactionHash, gift);
        if (unpaid.current.size > 32) unpaid.current.delete(unpaid.current.keys().next().value as string);
        return;
      }
      play(gift);
    },
    (paid) => {
      const held = paid.transactionHash ? unpaid.current.get(paid.transactionHash) : undefined;
      if (!held || sentFromHere(paid.transactionHash)) return;
      unpaid.current.delete(paid.transactionHash!);
      // What was paid, not what was claimed, and the gift that amount buys.
      play({ ...held, amount: paid.paidAmount, selectedTier: Number(paid.paidAmount) === 1500 && held.selectedTier === "AppleSauce" ? "AppleSauce" : undefined });
    },
  );

  return (
    <div ref={root} data-live-video-gifts className="pointer-events-none absolute inset-0 z-[5] overflow-hidden">
      {/* The picture is small here: the banner names the sender, in place of the tip card and its coins. */}
      <GiftShow items={items} named sound={volume} />
    </div>
  );
}
