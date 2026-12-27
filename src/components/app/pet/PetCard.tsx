/**
 * A stream pet's card: the pet, its name and stage, how it feels, and how far
 * it is from growing up. Used on the creator's profile and in Live Studio.
 */
import { useTranslation } from 'react-i18next';
import { motion, useReducedMotion } from 'framer-motion';
import { EyeOff, Play } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { PetEvolution } from './PetEvolution';
import type { StreamPet } from '@/lib/api/dehub/stream-pet';
import { formatCount } from '@/lib/format-count';
import { cn } from '@/lib/utils';
import { PetSprite } from './PetSprite';

/** Hours left until it falls asleep, rounded up, never below one. */
function hoursUntil(iso: string | null): number {
  if (!iso) return 0;
  return Math.max(1, Math.ceil((new Date(iso).getTime() - Date.now()) / 3_600_000));
}

export function petMoodLine(t: (k: string, o?: Record<string, unknown>) => string, pet: StreamPet, own: boolean): string {
  if (pet.mood === 'egg') return t(own ? 'streamPet.mood.eggOwn' : 'streamPet.mood.egg');
  if (pet.streamingNow) return t('streamPet.mood.streaming');
  if (pet.mood === 'asleep') return t(own ? 'streamPet.mood.asleepOwn' : 'streamPet.mood.asleep');
  if (pet.mood === 'hungry') return t('streamPet.mood.hungry', { hours: hoursUntil(pet.sleepsAt) });
  return t('streamPet.mood.happy');
}

/** What the owner's waiting Requests board requests fed it today. Null when there is nothing to say. */
export function petRequestLine(t: (k: string, o?: Record<string, unknown>) => string, pet: StreamPet, own: boolean): string | null {
  if (pet.requestFoodToday > 0) {
    return t('streamPet.requestsToday', { count: pet.requestFoodToday, formatted: formatCount(pet.requestFoodToday) });
  }
  if (own && pet.mood !== 'egg' && pet.requestsWaiting > 0) return t('streamPet.requestsTomorrow');
  return null;
}

/** The owner's first post of the day is a big meal. Null when there is nothing to say. */
export function petPostLine(t: (k: string, o?: Record<string, unknown>) => string, pet: StreamPet, own: boolean): string | null {
  if (pet.postMealToday) return own ? t('streamPet.postFedOwn', { defaultValue: 'Fed by your post today' }) : t('streamPet.postFed', { defaultValue: "Fed by today's post" });
  if (own && pet.postMealSnacks) return t('streamPet.postHint', { defaultValue: 'Your first post today is a big meal' });
  return null;
}

export function PetCard({ pet, own = false, className, onHide }: { pet: StreamPet; own?: boolean; className?: string; onHide?: () => void }) {
  const { t } = useTranslation();
  const reduceMotion = useReducedMotion();
  const [playing, setPlaying] = useState(false);
  const previous = useRef(pet);
  const stop = useCallback(() => setPlaying(false), []);
  useEffect(() => {
    const last = previous.current;
    previous.current = pet;
    if (last.owner !== pet.owner || last.hatchedAt !== pet.hatchedAt) stop();
    else if (own && !reduceMotion && pet.stageIndex > last.stageIndex) setPlaying(true);
  }, [pet, own, reduceMotion, stop]);
  useEffect(() => {
    if (!playing) return;
    const timeout = window.setTimeout(stop, 12000);
    return () => window.clearTimeout(timeout);
  }, [playing, pet.stage, stop]);
  const percent = Math.round(pet.progress * 100);
  const toNext = pet.nextStageFood == null ? 0 : Math.max(0, pet.nextStageFood - pet.food);
  const nextStage = pet.nextStageFood == null ? null : ['egg', 'baby', 'kid', 'teen', 'grown', 'legend'][pet.stageIndex + 1];
  const hours = Math.floor(pet.streamedMinutes / 60);
  const requestLine = petRequestLine(t, pet, own);
  const postLine = petPostLine(t, pet, own);

  return (
    <div
      data-stream-pet-card
      data-pet-mood={pet.mood}
      className={cn('relative overflow-hidden rounded-2xl border border-white/10 bg-white/[0.03] p-4', className)}
    >
      <div className="relative flex items-center gap-4">
        <button type="button" className="relative shrink-0" disabled={pet.stage === 'egg'}
          aria-label={pet.name + ' · ' + t(`streamPet.stage.${pet.stage}`)}
          aria-pressed={playing} onClick={() => setPlaying(!playing)}>
          <PetSprite look={pet.look} color={pet.color} stage={pet.stage} mood={pet.mood} size={104} alive title={pet.name} />
          {pet.stage !== 'egg' && <Play aria-hidden className="absolute bottom-0 right-0 size-6 rounded-full bg-black/70 p-1 text-white" />}
        </button>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="truncate text-base font-semibold text-white">{pet.name}</span>
            <span className="rounded-lg border border-white/15 bg-white/[0.06] px-2 py-0.5 text-[11px] text-white/80">
              {t(`streamPet.stage.${pet.stage}`)}
            </span>
            {onHide && (
              <button
                type="button"
                onClick={onHide}
                aria-label={t('profileCards.hideFromProfile')}
                title={t('profileCards.hideFromProfile')}
                className="ml-auto inline-flex h-8 w-8 items-center justify-center rounded-full text-white/55 transition-colors hover:bg-white/10 hover:text-white"
              >
                <EyeOff className="h-4 w-4" />
              </button>
            )}
          </div>
          <p className="mt-1 text-sm leading-snug text-white/70">{petMoodLine(t, pet, own)}</p>
          <p className="mt-1 text-[11px] text-white/45">
            {t('streamPet.snacks', { count: pet.food, formatted: formatCount(pet.food) })}
            {hours > 0 && (
              <>
                <span className="text-white/30"> · </span>
                {t('streamPet.hoursStreamed', { count: hours, formatted: formatCount(hours) })}
              </>
            )}
          </p>
          {own && postLine && (
            <p data-pet-post={pet.postMealToday ? 'fed' : 'hint'} className={cn('mt-0.5 text-[11px]', pet.postMealToday ? 'text-white/75' : 'text-white/45')}>
              {postLine}
            </p>
          )}
          {own && requestLine && (
            <p data-pet-requests className="mt-0.5 text-[11px] text-white/45">
              {requestLine}
            </p>
          )}
          {own && pet.mood !== 'egg' && (
            <p data-pet-chat className="mt-0.5 text-[11px] text-white/45">
              {t('streamPet.chatToday', {
                defaultValue: 'Chat snacks today: {{done}} of {{cap}}',
                done: formatCount(pet.chatFoodToday),
                cap: formatCount(pet.chatSnacksPerDay),
              })}
            </p>
          )}
        </div>
      </div>
      {playing && pet.stage !== 'egg' && (
        <div className="relative mx-auto mt-3 aspect-[480/387] w-full max-w-sm overflow-hidden rounded-xl">
          <PetEvolution key={pet.stage} pet={pet} stage={pet.stage} onEnd={stop} />
        </div>
      )}
      {nextStage && (
        <>
          <div
            role="progressbar"
            aria-valuenow={percent}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-label={t('streamPet.toNext', { count: toNext, formatted: formatCount(toNext), stage: t(`streamPet.stage.${nextStage}`) })}
            className="relative mt-4 h-2 overflow-hidden rounded-full border border-white/10 bg-white/[0.06]"
          >
            <motion.div
              data-pet-fill
              className="absolute inset-y-0 left-0 rounded-full bg-gradient-to-r from-white/40 via-white/75 to-white"
              initial={reduceMotion ? false : { width: 0 }}
              animate={{ width: `${Math.max(percent, pet.progress > 0 ? 3 : 0)}%` }}
              transition={{ duration: reduceMotion ? 0 : 1, ease: [0.22, 1, 0.36, 1] }}
            />
          </div>
          <p className="mt-2 text-right text-[11px] text-white/60">
            {t('streamPet.toNext', { count: toNext, formatted: formatCount(toNext), stage: t(`streamPet.stage.${nextStage}`) })}
          </p>
        </>
      )}
    </div>
  );
}
