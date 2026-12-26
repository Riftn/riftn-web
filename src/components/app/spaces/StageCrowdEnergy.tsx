/**
 * StageCrowdEnergy
 * ================
 * The room's live energy under the speaker: a score and a meter that climb
 * with reactions and chat and ease back down when the room goes quiet, plus
 * the reactions stacking up beside it.
 *
 * Everyone computes it from the same broadcasts (lib/stage-crowd-energy), so
 * the host and the listeners see the same reading.
 *
 * @module components/app/spaces/StageCrowdEnergy
 */

import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { cn } from '@/lib/utils';
import { formatCount } from '@/lib/format-count';
import {
  crowdEnergyLevelKey,
  readCrowdEnergy,
  subscribeCrowdEnergy,
  type CrowdEnergy,
} from '@/lib/stage-crowd-energy';
import { stageSynthInks } from './StageSynthLoops';

const TICK_MS = 500;
const STACKS_SHOWN = 4;

function prefersReducedMotion() {
  return typeof window !== 'undefined' && (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false);
}

function StackChip({ emoji, count, reduce }: { emoji: string; count: number; reduce: boolean }) {
  const ref = useRef<HTMLSpanElement>(null);
  const last = useRef(count);
  useEffect(() => {
    if (count > last.current && !reduce) {
      ref.current?.animate(
        [{ transform: 'scale(1)' }, { transform: 'scale(1.18)' }, { transform: 'scale(1)' }],
        { duration: 260, easing: 'cubic-bezier(0.25,0.8,0.25,1)' },
      );
    }
    last.current = count;
  }, [count, reduce]);
  return (
    <span
      ref={ref}
      className="inline-flex items-center gap-1 h-7 px-2 rounded-lg bg-white/[0.06] border border-white/10 text-[13px] text-white"
    >
      <span aria-hidden>{emoji}</span>
      <span className="font-bold tabular-nums">{formatCount(count)}</span>
    </span>
  );
}

export function StageCrowdEnergy({ spaceId, className }: { spaceId: string; className?: string }) {
  const { t } = useTranslation();
  const [energy, setEnergy] = useState<CrowdEnergy>(() => readCrowdEnergy(spaceId));
  const [reduce] = useState(prefersReducedMotion);

  useEffect(() => {
    const read = () => setEnergy(readCrowdEnergy(spaceId));
    read();
    const unsubscribe = subscribeCrowdEnergy(read);
    // The score fades on its own, so it is re-read while the tab is showing.
    let timer: ReturnType<typeof setInterval> | undefined;
    const start = () => {
      clearInterval(timer);
      timer = setInterval(read, TICK_MS);
    };
    const onVisibility = () => {
      if (document.hidden) clearInterval(timer);
      else { read(); start(); }
    };
    start();
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      unsubscribe();
      clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [spaceId]);

  const [inkA, inkB] = stageSynthInks(typeof document !== 'undefined' ? document.documentElement.dataset.theme : null);
  const { score, trend, stacks } = energy;

  return (
    <div
      role="meter"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={score}
      aria-label={t('stages.crowdEnergy.title')}
      className={cn('w-full max-w-md mx-auto rounded-2xl bg-white/[0.04] border border-white/10 p-3', className)}
    >
      <div className="flex items-baseline justify-between gap-3">
        <span className="text-[12px] font-semibold text-white/60">{t('stages.crowdEnergy.title')}</span>
        <span className="flex items-baseline gap-2 min-w-0">
          <span className="text-[12px] text-white/60 truncate">{t(crowdEnergyLevelKey(score))}</span>
          {trend !== 0 && (
            <span className="text-[11px] font-bold tabular-nums text-white/70">
              {trend > 0 ? '↑' : '↓'} {Math.abs(trend)}
            </span>
          )}
          <span className="text-[20px] font-extrabold leading-none tabular-nums text-white">{score}%</span>
        </span>
      </div>
      <div className="mt-2 h-1.5 rounded-full bg-white/10 overflow-hidden">
        <div
          className={cn('h-full rounded-full', !reduce && 'transition-[width] duration-500 ease-out')}
          style={{
            width: `${Math.max(score, 2)}%`,
            background: `linear-gradient(90deg, ${inkA}, ${inkB})`,
            boxShadow: score >= 45 ? `0 0 ${Math.round(score / 8)}px ${inkA}` : undefined,
          }}
        />
      </div>
      {stacks.length > 0 && (
        <div className="mt-2.5 flex flex-wrap gap-1.5">
          {stacks.slice(0, STACKS_SHOWN).map(([emoji, count]) => (
            <StackChip key={emoji} emoji={emoji} count={count} reduce={reduce} />
          ))}
        </div>
      )}
    </div>
  );
}

export default StageCrowdEnergy;
