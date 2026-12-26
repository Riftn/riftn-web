/**
 * The creator's pet in the corner of their live stream. Everyone watching sees
 * it bob along; a tap opens a small card where a viewer can buy it a snack with
 * the channel points they earned on this channel. When anyone feeds it, it
 * chomps and a line rises from it saying who did. Viewers can hold and drag it
 * anywhere over the video, or flick it hard to throw it off the screen (see
 * usePetToss).
 *
 * Loaded on demand by the live card. Draws nothing when the creator has no pet
 * or keeps it off their stream.
 */
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { getMyStreamPoints } from '@/lib/api/dehub/live-rewards';
import { feedErrorKey, feedStreamPet, getStreamPet, watchStreamPet, type PetFeeder, type StreamPet, type StreamPetState } from '@/lib/api/dehub/stream-pet';
import { formatCount } from '@/lib/format-count';
import { cn } from '@/lib/utils';
import { PointsIcon } from '@/components/app/live/points/PointsIcon';
import { PetSprite } from './PetSprite';
import { petMoodLine } from './PetCard';
import { personName } from '@/lib/person-name';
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

const who = (f: PetFeeder) => personName(f);

export default function StreamPetCorner({ streamId, own = false, signedIn = false, onSignIn, className, initiallyOpen = false }: Props) {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const key = ['stream-pet', streamId, signedIn];
  const { data } = useQuery({ queryKey: key, queryFn: () => getStreamPet(streamId, signedIn), staleTime: 60_000, refetchInterval: 5 * 60_000, retry: false });
  const pet = data?.pet ?? null;
  const free = !!data?.freeSnack;
  const [open, setOpen] = useState(initiallyOpen);
  const [chomp, setChomp] = useState(0);
  const [fedLine, setFedLine] = useState<{ id: number; text: string } | null>(null);
  const lineTimer = useRef<number>();
  const toss = usePetToss();

  useEffect(() => {
    const sub = watchStreamPet(streamId, (u) => {
      qc.setQueryData<StreamPetState>(key, (prev) => ({ pet: u.pet, freeSnack: !!prev?.freeSnack }));
      if (u.fed) {
        setChomp((n) => n + 1);
        window.clearTimeout(lineTimer.current);
        setFedLine({ id: Date.now(), text: t('streamPet.fedBy', { name: who(u.fed.by), pet: u.pet?.name ?? '' }) });
        lineTimer.current = window.setTimeout(() => setFedLine(null), 2600);
      }
    });
    return () => {
      sub.leave();
      window.clearTimeout(lineTimer.current);
    };
  }, [streamId, signedIn]); // eslint-disable-line react-hooks/exhaustive-deps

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
      qc.setQueryData<StreamPetState>(key, (prev) => ({ pet: res.pet ?? prev?.pet ?? null, freeSnack: false }));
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
        </div>
      )}
      <div className="relative">
        {fedLine && (
          <span
            key={fedLine.id}
            className="stream-pet-fed pointer-events-none absolute bottom-full right-0 mb-1 whitespace-nowrap rounded-full border border-white/15 bg-black/60 px-2.5 py-1 text-[11px] font-medium text-white backdrop-blur-md"
          >
            {fedLine.text}
          </span>
        )}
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
          <PetSprite color={pet.color} stage={pet.stage} mood={pet.mood} size={64} chomp={chomp} />
        </button>
      </div>
      </div>
    </div>
  );
}

export type { StreamPet };
