/**
 * The creator's pet in the corner of their live stream. Everyone watching sees
 * it wander out into the picture and back; a tap calls it home and opens a small
 * card where a viewer can buy it a snack with the channel points they earned on
 * this channel, and see who fed it most today.
 * When anyone feeds it or it grows up, it plays the moment and a line rises from
 * it saying what happened (see PetOnAir). Viewers can hold and drag it
 * anywhere over the video, or flick it hard to throw it off the screen (see
 * usePetToss).
 *
 * Loaded on demand by the live card. Draws nothing when the creator has no pet
 * or keeps it off their stream.
 */
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { getMyStreamPoints } from '@/lib/api/dehub/live-rewards';
import { feedErrorKey, feedStreamPet, getStreamPet, watchStreamPet, type StreamPet, type StreamPetState } from '@/lib/api/dehub/stream-pet';
import { buildAvatarUrl } from '@/lib/media-url';
import { LeaderboardUserAvatar } from '@/components/app/LeaderboardUserAvatar';
import { formatCount } from '@/lib/format-count';
import { cn } from '@/lib/utils';
import { useAuth } from '@/contexts/AuthContext';
import { PointsIcon } from '@/components/app/live/points/PointsIcon';
import { PetOnAir } from './PetOnAir';
import { petMoodLine } from './PetCard';
import { CARD_WIDTH, petCardSpot, type CardSpot } from './pet-card-spot';
import { personName } from '@/lib/person-name';
import { usePetMoments } from './pet-moments';
import { usePetScale } from './use-pet-walk';
import { usePetToss } from './usePetToss';

/** The card's air from the edges of the live. */
const EDGE = 12;

interface Props {
  streamId: string;
  own?: boolean;
  signedIn?: boolean;
  onSignIn?: () => void;
  className?: string;
  /** How far the live's own top bar reaches down; the card stays below it. */
  clearTop?: number;
  /** The state gallery shows the card already open. */
  initiallyOpen?: boolean;
}

export default function StreamPetCorner({ streamId, own = false, signedIn = false, onSignIn, className, clearTop = EDGE, initiallyOpen = false }: Props) {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const { walletAddress } = useAuth();
  const key = ['stream-pet', streamId, signedIn];
  const { data } = useQuery({ queryKey: key, queryFn: () => getStreamPet(streamId, signedIn), staleTime: 60_000, refetchInterval: 5 * 60_000, retry: false,
    // Entering a live signs the viewer in a moment later: the pet stays up through
    // that second answer instead of vanishing and starting its walk over.
    placeholderData: (previous, last) => (last?.queryKey[1] === streamId ? previous : undefined) });
  const pet = data?.pet ?? null;
  const free = !!data?.freeSnack;
  const [open, setOpen] = useState(initiallyOpen);
  const top = data?.topToday ?? [];
  const { queue, push } = usePetMoments();
  const settle = useRef<(() => { x: number; y: number }) | null>(null);
  const onWalk = useCallback((fn: () => { x: number; y: number }) => {
    settle.current = fn;
  }, []);
  const toss = usePetToss(settle);
  const [ref, scale] = usePetScale();
  const homeRef = useRef<HTMLDivElement>(null);
  const cardRef = useRef<HTMLDivElement>(null);
  const [spot, setSpot] = useState<CardSpot | null>(null);

  useEffect(() => {
    const sub = watchStreamPet(streamId, (u) => {
      qc.setQueryData<StreamPetState>(key, (prev) => ({ pet: u.pet, freeSnack: !!prev?.freeSnack, topToday: u.topToday ?? prev?.topToday ?? [] }));
      if (u.pet) push(u);
    });
    return () => sub.leave();
  }, [streamId, signedIn, push]); // eslint-disable-line react-hooks/exhaustive-deps

  const canFeed = !!pet && pet.feeding.enabled && !own;
  const points = useQuery({
    queryKey: ['live-points', streamId],
    queryFn: () => getMyStreamPoints(streamId),
    enabled: open && canFeed && signedIn,
    staleTime: 15_000,
  });
  const feed = useMutation({
    mutationFn: () => feedStreamPet(streamId),
    onSuccess: (res) => {
      qc.setQueryData<StreamPetState>(key, (prev) => ({ pet: res.pet ?? prev?.pet ?? null, freeSnack: false, topToday: prev?.topToday ?? [] }));
      void qc.invalidateQueries({ queryKey: ['live-points', streamId] });
      toast.success(t('streamPet.fed', { pet: pet?.name ?? '' }));
    },
    onError: (err) => toast.error(t(feedErrorKey(err))),
  });

  const cardOpen = open && !toss.dragging && !toss.flung;
  useLayoutEffect(() => {
    const card = cardRef.current;
    const home = homeRef.current;
    const live = ref.current?.offsetParent;
    if (!cardOpen || !card || !home || !live) return;
    const place = () => {
      const box = live.getBoundingClientRect();
      const at = home.getBoundingClientRect();
      const x = at.left - box.left - EDGE;
      const y = at.top - box.top - clearTop;
      const next = petCardSpot({ width: box.width - EDGE * 2, height: box.height - clearTop - EDGE }, { x, y, size: at.width }, card.scrollHeight + 2);
      setSpot({ ...next, left: next.left - x, top: next.top - y });
    };
    place();
    const watch = new ResizeObserver(place);
    watch.observe(card);
    watch.observe(live);
    return () => watch.disconnect();
  }, [cardOpen, clearTop, ref, scale, pet?.stage]);

  if (!pet || toss.gone) return null;
  const balance = points.data?.balance ?? null;
  const short = !free && balance != null && balance < pet.feeding.cost;

  return (
    <div ref={ref} data-no-navigate data-keep-dark data-on-media data-stream-pet-corner onClick={(e) => e.stopPropagation()} className={cn('pointer-events-auto flex flex-col items-end', className)}>
      <div ref={homeRef} data-stream-pet-toss={toss.flung ? 'flung' : toss.dragging ? 'dragging' : undefined} className="relative flex flex-col items-end" style={toss.style}>
      {cardOpen && (
        <div
          ref={cardRef}
          data-stream-pet-panel
          style={spot ?? { visibility: 'hidden', width: CARD_WIDTH }}
          className="absolute z-10 overflow-y-auto rounded-2xl border border-white/15 bg-black/55 p-3 text-white shadow-lg backdrop-blur-[24px] backdrop-saturate-[180%] stream-pet-fed-in"
        >
          <div className="flex items-center gap-2">
            <span className="min-w-0 flex-1 truncate text-sm font-semibold">{pet.name}</span>
            <span className="text-xs text-zinc-400">{t(`streamPet.stage.${pet.stage}`)}</span>
          </div>
          <p className="mt-1 text-xs leading-snug text-white/70">{petMoodLine(t, pet, own)}</p>
          <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-white/10">
            <div className="h-full rounded-full bg-white/80 transition-[width] duration-700" style={{ width: `${Math.round(pet.progress * 100)}%` }} />
          </div>
          {canFeed && (
            <>
              <button
                type="button"
                disabled={signedIn && (feed.isPending || short)}
                onClick={() => (signedIn ? feed.mutate() : onSignIn?.())}
                data-keep-white
                className="mt-3 flex h-10 w-full items-center justify-center gap-1.5 rounded-[10px] bg-white px-3 text-sm font-semibold text-black transition-opacity hover:opacity-90 disabled:opacity-50"
              >
                {t('streamPet.feed')}
                <span className="inline-flex items-center gap-1 text-[13px] tabular-nums text-black/70">
                  {free ? (
                    t('streamPet.free', { defaultValue: 'Free' })
                  ) : (
                    <>
                      <PointsIcon className="h-3 w-3" />
                      {formatCount(pet.feeding.cost)}
                    </>
                  )}
                </span>
              </button>
              {!(signedIn && free) && <p className="mt-1.5 text-center text-[11px] text-white/70">
                {!signedIn
                  ? t('streamPet.signIn')
                  : balance == null
                    ? t('streamPet.pointsHint')
                    : t('streamPet.balance', { formatted: formatCount(balance) })}
              </p>}
            </>
          )}
          {top.length > 0 && (
            <div data-stream-pet-top className="mt-3 border-t border-white/10 pt-2.5">
              <p className="text-[11px] text-white/55">{t('streamPet.topToday', { defaultValue: 'Top feeders today' })}</p>
              <ol className="mt-1.5 space-y-1.5">
                {top.map((f) => (
                  <li key={f.address} className="flex items-center gap-2 text-xs">
                    <LeaderboardUserAvatar avatarUrl={buildAvatarUrl(f.address, f.avatarImageUrl)} fallbackSeed={f.address} displayName={personName(f)} className="h-5 w-5" />
                    <span className="min-w-0 flex-1 truncate">{personName(f)}</span>
                    <span className="tabular-nums text-white/70">{t('streamPet.snacks', { count: f.snacks ?? 0, formatted: formatCount(f.snacks ?? 0) })}</span>
                  </li>
                ))}
              </ol>
            </div>
          )}
        </div>
      )}
      <div className="relative">
        <button
          type="button"
          aria-label={t('streamPet.open', { pet: pet.name })}
          aria-expanded={open}
          {...toss.handlers}
          onClick={() => {
            if (toss.consumeDragClick()) return;
            setOpen((v) => !v);
          }}
          className={cn(
            'flex min-h-11 min-w-11 touch-none select-none items-end justify-center transition-transform duration-200 active:scale-95',
            toss.dragging ? 'cursor-grabbing scale-110' : 'cursor-grab',
          )}
        >
          <PetOnAir pet={pet} queue={queue} scale={scale} me={walletAddress} hold={open || toss.dragging || toss.flung} onWalk={onWalk} />
        </button>
      </div>
      </div>
    </div>
  );
}

export type { StreamPet };
