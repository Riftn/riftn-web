/**
 * The creator's pet in the corner of their live stream. Everyone watching sees
 * it bob along; a tap opens a small card where a viewer can buy it a snack with
 * the channel points they earned on this channel, and see who fed it most today.
 * When anyone feeds it or it grows up, it plays the moment and a line rises from
 * it saying what happened (see PetOnAir). Viewers can hold and drag it
 * anywhere over the video, or flick it hard to throw it off the screen (see
 * usePetToss).
 *
 * Loaded on demand by the live card. Draws nothing when the creator has no pet
 * or keeps it off their stream.
 */
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { getMyStreamPoints } from '@/lib/api/dehub/live-rewards';
import { feedErrorKey, feedStreamPet, getStreamPet, watchStreamPet, type StreamPet, type StreamPetState } from '@/lib/api/dehub/stream-pet';
import { buildAvatarUrl } from '@/lib/media-url';
import { LeaderboardUserAvatar } from '@/components/app/LeaderboardUserAvatar';
import { formatCount } from '@/lib/format-count';
import { cn } from '@/lib/utils';
import { PointsIcon } from '@/components/app/live/points/PointsIcon';
import { PetOnAir } from './PetOnAir';
import { petMoodLine } from './PetCard';
import { personName } from '@/lib/person-name';
import { usePetMoments } from './pet-moments';
import { usePetToss } from './usePetToss';

interface Props {
  streamId: string;
  own?: boolean;
  signedIn?: boolean;
  onSignIn?: () => void;
  className?: string;
  /** The state gallery shows the card already open. */
  initiallyOpen?: boolean;
}

export default function StreamPetCorner({ streamId, own = false, signedIn = false, onSignIn, className, initiallyOpen = false }: Props) {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const key = ['stream-pet', streamId, signedIn];
  const { data } = useQuery({ queryKey: key, queryFn: () => getStreamPet(streamId, signedIn), staleTime: 60_000, refetchInterval: 5 * 60_000, retry: false });
  const pet = data?.pet ?? null;
  const free = !!data?.freeSnack;
  const [open, setOpen] = useState(initiallyOpen);
  const top = data?.topToday ?? [];
  const { queue, push } = usePetMoments();
  const toss = usePetToss();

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

  if (!pet || toss.gone) return null;
  const balance = points.data?.balance ?? null;
  const short = !free && balance != null && balance < pet.feeding.cost;

  return (
    <div data-no-navigate data-keep-dark data-on-media data-stream-pet-corner onClick={(e) => e.stopPropagation()} className={cn('pointer-events-auto flex flex-col items-end', className)}>
      <div data-stream-pet-toss={toss.flung ? 'flung' : toss.dragging ? 'dragging' : undefined} className="flex flex-col items-end" style={toss.style}>
      {open && !toss.dragging && !toss.flung && (
        <div
          data-stream-pet-panel
          className="mb-2 w-56 rounded-2xl border border-white/15 bg-black/55 p-3 text-white shadow-lg backdrop-blur-[24px] backdrop-saturate-[180%] stream-pet-fed-in"
        >
          <div className="flex items-center gap-2">
            <span className="min-w-0 flex-1 truncate text-sm font-semibold">{pet.name}</span>
            <span className="rounded-full border border-white/15 bg-white/10 px-2 py-0.5 text-[10px] text-white/80">{t(`streamPet.stage.${pet.stage}`)}</span>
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
                className="mt-3 flex w-full items-center justify-center gap-1.5 rounded-xl border border-white/20 bg-white/15 px-3 py-2 text-xs font-semibold transition-colors hover:bg-white/25 disabled:opacity-50"
              >
                {t('streamPet.feed')}
                <span className="inline-flex items-center gap-1 tabular-nums text-white/80">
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
              <p className="mt-1.5 text-center text-[10px] text-white/55">
                {!signedIn
                  ? t('streamPet.signIn')
                  : free
                    ? t('streamPet.freeHint', { defaultValue: 'Your first snack on each live is free' })
                    : balance == null
                    ? t('streamPet.pointsHint')
                    : t('streamPet.balance', { formatted: formatCount(balance) })}
              </p>
            </>
          )}
          {top.length > 0 && (
            <div data-stream-pet-top className="mt-3 border-t border-white/10 pt-2.5">
              <p className="text-[10px] text-white/55">{t('streamPet.topToday', { defaultValue: 'Top feeders today' })}</p>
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
            'flex h-16 w-16 touch-none select-none items-end justify-center transition-transform duration-200 active:scale-95',
            toss.dragging ? 'cursor-grabbing scale-110' : 'cursor-grab',
          )}
        >
          <PetOnAir pet={pet} queue={queue} />
        </button>
      </div>
      </div>
    </div>
  );
}

export type { StreamPet };
