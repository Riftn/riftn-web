/**
 * Getting Started Bento
 * =====================
 * The opt-in guided walkthrough, as a bento in the right rail. One row per
 * step: click it to go there, click its circle to tick it off. Only the next
 * step says a word about itself, and only the step just finished asks "Was
 * this easy?".
 *
 * Deliberately NOT part of HomeIntro. That panel is prerendered into
 * index.html by scripts/build-home-intro-html.mjs, so it may not use hooks,
 * `window` or `localStorage`, and it is signed-out marketing besides. This is
 * a signed-in, per-account, multi-day thing and has to be its own component.
 *
 * Three states, in order of how often they are drawn:
 *   1. the opt-in card, for a brand-new account that has not been asked;
 *   2. the checklist, once somebody says yes;
 *   3. a thank-you, once every step is done or skipped.
 *
 * The rating is the whole point of the feature and is asked per step rather
 * than once at the end: "was the app easy" produces a mood, "was setting a
 * username easy" produces a fix.
 *
 * @module components/app/GettingStartedBento
 */

import { useEffect } from 'react';
import { useStableNavigate } from '@/hooks/use-stable-navigate';
import { useTranslation } from 'react-i18next';
import { ChevronRight } from 'lucide-react';
import Check from "@/components/ui/cut-icons/check";
import ThumbsDown from "@/components/ui/cut-icons/dislike";
import ThumbsUp from "@/components/ui/cut-icons/like";
import X from "@/components/ui/cut-icons/close";

import { Button } from '@/components/ui/button';
import { useOnboarding } from '@/contexts/OnboardingChecklistContext';
import { useOptionalGlobalDropZone } from '@/hooks/use-global-drop-zone';
import {
  ONBOARDING_STEPS,
  lastDoneStep,
  nextOnboardingStep,
  type OnboardingStepDef,
} from '@/lib/onboarding-steps';
import { cn } from '@/lib/utils';

/** Same chrome as the panels either side of it in the rail. */
const BENTO_CLASS = 'bg-zinc-900 rounded-2xl p-4';
const TOUR_ICON = '/theme-icons/system/guide.webp';

export function GettingStartedBento() {
  const { t } = useTranslation();
  const navigate = useStableNavigate();
  const onboarding = useOnboarding();
  const dropZone = useOptionalGlobalDropZone();

  // The step somebody is actually looking at is the first unsettled one, and
  // that is the only step a render should count as "viewed". Recording a view
  // for all seven at once would make the drop-off map say every member reached
  // every step, which is the one thing it exists to disprove.
  const nextStepId = onboarding ? nextOnboardingStep(onboarding.steps)?.id ?? null : null;
  const recordView = onboarding?.recordView;
  const showingChecklist =
    !!onboarding && !onboarding.loading && !!onboarding.progress && onboarding.active && !onboarding.complete;

  useEffect(() => {
    if (showingChecklist && nextStepId) recordView?.(nextStepId);
  }, [showingChecklist, nextStepId, recordView]);

  if (!onboarding || onboarding.loading) return null;

  const { progress, steps, settled, total, percentage, complete, active, shouldOffer } = onboarding;

  // ── 1. The offer ──────────────────────────────────────────────────────────
  if (shouldOffer) {
    return (
      <div data-side-panel className={BENTO_CLASS}>
        <img src={TOUR_ICON} alt="" aria-hidden="true" className="mb-2 h-12 w-12 object-contain" />
        <h2 className="text-base font-bold text-white">{t('onboarding.optIn.title')}</h2>
        <p className="mt-1 text-sm leading-5 text-zinc-400">{t('onboarding.optIn.body')}</p>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <Button size="sm" className="rounded-[10px] font-semibold" onClick={onboarding.start}>
            {t('onboarding.optIn.yes')}
          </Button>
          <Button
            size="sm"
            variant="ghost"
            className="rounded-xl text-zinc-400"
            onClick={onboarding.decline}
          >
            {t('onboarding.optIn.no')}
          </Button>
        </div>
      </div>
    );
  }

  if (!progress || !active) return null;

  // ── 3. The thank-you ──────────────────────────────────────────────────────
  if (complete) {
    return (
      <div data-side-panel className={BENTO_CLASS}>
        <div className="flex items-start justify-between gap-2">
          <h2 className="text-base font-bold text-white">{t('onboarding.checklist.finishedTitle')}</h2>
          <button
            type="button"
            onClick={onboarding.dismiss}
            aria-label={t('onboarding.checklist.dismiss')}
            className="rounded-lg p-1 text-zinc-500 transition-colors hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <p className="mt-1 text-sm leading-5 text-zinc-400">
          {t('onboarding.checklist.finishedBody')}
        </p>
      </div>
    );
  }

  // ── 2. The checklist ──────────────────────────────────────────────────────
  const rated = lastDoneStep(steps);
  const go = (step: OnboardingStepDef) => {
    onboarding.recordView(step.id);
    if (step.route) navigate(step.route);
    else dropZone?.openPostModal();
  };

  return (
    <div data-side-panel className={BENTO_CLASS}>
      <div className="flex items-start justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <img src={TOUR_ICON} alt="" aria-hidden="true" className="h-8 w-8 object-contain" />
          <h2 className="text-base font-bold text-white">{t('onboarding.checklist.title')}</h2>
        </div>
        <button
          type="button"
          onClick={onboarding.dismiss}
          aria-label={t('onboarding.checklist.dismiss')}
          className="rounded-lg p-1 text-zinc-500 transition-colors hover:text-white"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <div
        role="img"
        aria-label={t('onboarding.checklist.progress', { done: settled, total })}
        className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-white/15"
      >
        <div
          className="h-full rounded-full bg-white/70 transition-[width] duration-500"
          style={{ width: `${percentage}%` }}
        />
      </div>

      <ul className="mt-1 divide-y divide-white/10">
        {ONBOARDING_STEPS.map((step) => {
          const state = steps[step.id] || {};
          const done = !!state.done || !!state.skipped;
          return (
            <li key={step.id}>
              <div className="flex items-center">
                <button
                  type="button"
                  role="checkbox"
                  aria-checked={done}
                  aria-label={t('onboarding.checklist.done')}
                  onClick={() => { if (!done) onboarding.markDone(step.id); }}
                  className="-ml-2.5 flex h-11 w-11 shrink-0 items-center justify-center"
                >
                  <span
                    className={cn(
                      'flex h-[22px] w-[22px] items-center justify-center rounded-full border-[1.5px] transition-colors',
                      done ? 'border-white bg-white text-black' : 'border-white/60',
                    )}
                  >
                    {done && <Check className="h-3 w-3" />}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => go(step)}
                  className="flex min-w-0 flex-1 items-center gap-2 py-3 text-left"
                >
                  <span className="min-w-0 flex-1">
                    <span className={cn('block text-sm leading-5', done ? 'text-zinc-400' : 'font-medium text-white')}>
                      {t(`onboarding.steps.${step.id}.title`)}
                    </span>
                    {step.id === nextStepId && (
                      <span className="mt-0.5 block text-[13px] leading-5 text-zinc-400">
                        {t(`onboarding.steps.${step.id}.body`)}
                      </span>
                    )}
                  </span>
                  <ChevronRight aria-hidden className="h-4 w-4 shrink-0 text-zinc-400" />
                </button>
              </div>

              {/* Asked about the step just finished, not in a column of eight. */}
              {step.id === rated && (
                <div className="flex items-center gap-2 pb-2 pl-[34px]">
                  <span className="flex-1 text-[13px] text-zinc-400">
                    {t(state.rating ? 'onboarding.rating.thanks' : 'onboarding.rating.question')}
                  </span>
                  {!state.rating && (
                    <>
                      <button
                        type="button"
                        aria-label={t('onboarding.rating.easy')}
                        onClick={() => onboarding.rate(step.id, 'easy')}
                        className="rounded-lg p-2 text-zinc-400 transition-colors hover:text-white"
                      >
                        <ThumbsUp className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        aria-label={t('onboarding.rating.hard')}
                        onClick={() => onboarding.rate(step.id, 'hard')}
                        className="rounded-lg p-2 text-zinc-400 transition-colors hover:text-white"
                      >
                        <ThumbsDown className="h-4 w-4" />
                      </button>
                    </>
                  )}
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
