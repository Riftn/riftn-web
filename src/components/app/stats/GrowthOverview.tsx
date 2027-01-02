import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import Check from '@/components/ui/cut-icons/check';
import { USER_STATS_ENDPOINT, type UserStats } from '@/hooks/use-user-stats';
import { useAgentStats } from '@/hooks/use-agent-stats';
import { formatCount } from '@/lib/format-count';
import { cn } from '@/lib/utils';
import { ThemedIcon, type ThemeIconKey } from '@/components/app/war/WarHudIcon';
import { MissionCountdown } from './MissionCountdown';
import { compactMissionStep, missionBoard, type Mission } from './growthReport';
import './mission-motion.css';
import { shortDayTime } from '@/lib/short-date';


function download(stats: UserStats, csv: boolean) {
  const columns = ['date', 'registered', 'newUsers', 'activeDaily', 'activeWeekly', 'activeMonthly'] as const;
  const body = csv ? [
    columns.join(',') + ',fetchedAt,timezone',
    ...stats.history.days.map(row => [...columns.map(key => row[key]), stats.fetchedAt, 'UTC'].join(',')),
  ].join('\r\n') : JSON.stringify(stats, null, 2);
  const link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob([body], { type: csv ? 'text/csv' : 'application/json' }));
  link.download = 'riftn-community.' + (csv ? 'csv' : 'json');
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}

const MISSION_ICONS: Record<string, ThemeIconKey> = {
  activeDaily: 'stats',
  registered: 'subscriptions',
  activeMonthly: 'communities',
  agents: 'assistant',
  interactions: 'messages',
};

/** True from the first time the element is on screen, so its bar glides in view. */
function useSeen<T extends Element>() {
  const ref = useRef<T>(null);
  const [seen, setSeen] = useState(false);
  useEffect(() => {
    if (!ref.current || typeof IntersectionObserver === 'undefined') {
      setSeen(true);
      return;
    }
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return;
      setSeen(true);
      observer.disconnect();
    }, { threshold: 0.2 });
    observer.observe(ref.current);
    return () => observer.disconnect();
  }, []);
  return [ref, seen] as const;
}

/**
 * One open mission: theme icon, title, the
 * percent, and the bar to the next rung. The ladder sits under it.
 * The figures always show their real value; only the bar moves.
 */
function MissionCard({ mission, order, label, period, formatDate }: {
  mission: Mission;
  order: number;
  label: string;
  period: string;
  formatDate: (iso: string, month: boolean) => string;
}) {
  const { t } = useTranslation();
  const [card, seen] = useSeen<HTMLElement>();
  const goal = t('statsGrowth.roadTo', { target: formatCount(mission.target), label });
  const percent = Math.min(100, mission.percent ?? 0);
  // A mission with one goal has no ladder to show.
  const ladder = mission.steps.length > 1;
  const stage = !ladder ? '' : mission.done
    ? t('statsGrowth.allDone')
    : t('statsGrowth.stage', { n: mission.stage, total: mission.steps.length });
  // Light themes draw the lit parts in ink for contrast.
  const ink = '[html[data-theme=light]_&]:text-[#111114] [html[data-system-tone=light]_&]:text-[#111114]';
  return (
    <article ref={card} data-page-bento data-kit-section className="min-w-0 bg-zinc-900 p-4">
      <div className="flex items-center gap-3">
        <span aria-hidden className="grid h-10 w-10 shrink-0 place-items-center">
          <ThemedIcon icon={MISSION_ICONS[mission.key] ?? 'stats'} alt="" className="h-8 w-8 object-contain" />
        </span>
        <div className="min-w-0 flex-1">
          <h3 aria-label={mission.key === 'interactions' ? undefined : goal} className="text-[15px] font-semibold leading-snug text-white">
            {mission.key === 'interactions' ? (
              <Dialog>
                <DialogTrigger asChild>
                  <button type="button" aria-label={goal} className="block w-full text-start underline decoration-dotted underline-offset-4">{label}</button>
                </DialogTrigger>
                <DialogContent className="max-h-[85dvh] overflow-y-auto">
                  <DialogTitle>{label}</DialogTitle>
                  <DialogDescription className="whitespace-pre-line text-start">
                    {t('statsGrowth.countingRules', { defaultValue: "Each eligible comment or reply to someone else counts once, whether you agree or disagree.\n\nUse at least five different words. Links, mentions, tags, emoji and filler don’t count. Don’t repeat the original or words posted in the last 30 days.\n\nOnly visible, unflagged comments by people in good standing count. Daily limits per person are 10 per post and 50 overall.\n\n“I prefer the path along the river” counts if original.\n\n“Nice, nice!” has too few words." })}
                  </DialogDescription>
                </DialogContent>
              </Dialog>
            ) : label}
          </h3>
          <p className="mt-0.5 text-xs leading-snug text-zinc-400 tabular-nums">{[period, stage].filter(Boolean).join(' · ')}</p>
        </div>
        {mission.value != null && (
          <span className={cn('shrink-0 text-xl font-semibold tabular-nums text-white', ink)}>{percent}%</span>
        )}
      </div>

      {mission.value == null ? (
        <p className="mt-3 text-sm text-zinc-400">{t('statsGrowth.unavailable')}</p>
      ) : (
        <>
          <div role="progressbar" aria-label={goal} aria-valuemin={0} aria-valuemax={mission.target}
            aria-valuenow={Math.min(mission.target, mission.value)} data-mission-bar
            className={cn(
              'mt-3 h-2 rounded-full text-[var(--tint-accent)] bg-[color-mix(in_srgb,currentColor_16%,transparent)]',
              ink,
            )}>
            <div data-mission-fill className={cn(
              'h-full rounded-full bg-current shadow-[0_0_10px_currentColor,0_0_2px_currentColor]',
              '[html[data-theme=light]_&]:shadow-none [html[data-system-tone=light]_&]:shadow-none',
            )} style={{ width: `${seen ? percent : 0}%`, '--mission-delay': `${order * 120}ms` } as CSSProperties}>
              {/* Keyed on the count, so a live change glides and sweeps again. */}
              {seen && percent > 0 && <span key={mission.value} aria-hidden data-mission-sweep />}
            </div>
          </div>
          <div className="mt-2 flex items-baseline justify-between gap-3 text-xs tabular-nums">
            <span className="text-zinc-300">
              {mission.remaining ? t('statsGrowth.toGo', { remaining: formatCount(mission.remaining) }) : t('statsGrowth.targetMet')}
            </span>
            <span className="shrink-0 font-semibold text-white">{formatCount(mission.value)} / {formatCount(mission.target)}</span>
          </div>
          {!mission.done && <MissionCountdown mission={mission.key} />}
        </>
      )}

      {mission.best && (
        <p className="mt-2 text-[11px] text-zinc-500">
          {t('statsGrowth.best', { value: formatCount(mission.best.value), date: formatDate(mission.best.date, false) })}
        </p>
      )}

      {!!mission.peopleToday && (
        <p className="mt-2 text-xs text-zinc-300 tabular-nums">
          {t('statsGrowth.peopleToday', { value: formatCount(mission.peopleToday) })}
        </p>
      )}

      {/* One line of equal steps on phones: a wrapped row left its last step alone underneath. */}
      {ladder && <ol className="mt-3 flex gap-1 sm:flex-wrap sm:gap-1.5">
        {mission.steps.map((step, index) => {
          const open = !mission.done && index === mission.stage - 1;
          return (
            <li key={step.target} aria-current={open ? 'step' : undefined}
              className={cn(
                'flex h-7 flex-1 items-center justify-center gap-1 rounded-lg border text-xs tabular-nums sm:flex-none sm:px-2',
                !compactMissionStep(mission, step.target) && 'max-[401px]:hidden',
                step.reached
                  ? 'border-transparent bg-[color-mix(in_srgb,currentColor_8%,transparent)] text-white'
                  : open
                    ? 'border-[color-mix(in_srgb,currentColor_45%,transparent)] font-semibold text-white'
                    : 'border-[color-mix(in_srgb,currentColor_25%,transparent)] text-zinc-500',
              )}>
              {step.reached && <Check aria-hidden className="hidden h-3 w-3 shrink-0 sm:block" />}
              {formatCount(step.target)}
              {step.reached && <span className="sr-only"> {t('statsGrowth.reached')}</span>}
            </li>
          );
        })}
      </ol>}
    </article>
  );
}

export function GrowthOverview({ stats }: { stats: UserStats }) {
  const { t, i18n } = useTranslation();
  const { data: agents } = useAgentStats();
  const [message, setMessage] = useState('');
  const { missions, finished } = missionBoard(stats, agents);
  const labelOf = (key: string, fallback: string) => t(`statsGrowth.goals.${key}`, { defaultValue: fallback });
  // Members is every account, one figure everywhere on the page.
  const periodOf = (key: string, fallback: string) => key === 'registered' ? t('statsGrowth.allMembers') : t(`statsGrowth.periods.${key}`, { defaultValue: fallback });
  const snapshotTime = Number.isNaN(Date.parse(stats.fetchedAt)) ? stats.fetchedAt : shortDayTime(stats.fetchedAt);
  const formatDate = (iso: string, month: boolean) => {
    const when = new Date((month ? iso + '-01' : iso) + 'T00:00:00Z');
    const options: Intl.DateTimeFormatOptions = month
      ? { month: 'long', year: 'numeric', timeZone: 'UTC' }
      : { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' };
    try {
      return when.toLocaleDateString(i18n.language || 'en', options);
    } catch {
      return when.toLocaleDateString('en', options);
    }
  };

  async function share() {
    const url = 'https://riftn.com/stats';
    const text = ['RIFTN · ' + t('statsGrowth.boardTitle'), ...missions
      .filter(mission => mission.value != null)
      .map(mission => labelOf(mission.key, mission.label) + ' ' + formatCount(mission.value) + ' / ' + formatCount(mission.target)), snapshotTime]
      .join(' · ');
    try {
      if (navigator.share) await navigator.share({ text, url });
      else {
        await navigator.clipboard.writeText(text + ' ' + url);
        setMessage(t('statsGrowth.copied'));
      }
    } catch (error) {
      if ((error as Error).name !== 'AbortError') setMessage(text + ' ' + url);
    }
  }

  return (
    // A fragment, not a wrapper: each block is its own child of the page body,
    // so the kit's spacing and the immersive themes' edge-to-edge hairlines
    // apply to it exactly as they do on every other tab.
    <>
      <div data-scene-pane className="flex flex-wrap items-end justify-between gap-3 px-1 pt-2" aria-label={t('statsGrowth.ariaLabel')} role="group">
        <div className="min-w-0">
          <h2 className="text-base font-semibold text-white">{t('statsGrowth.boardTitle')}</h2>
          
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" data-kit-button="quiet" onClick={share}>{t('statsGrowth.share')}</button>
          {/* The person's own affiliate page: their invite link and what it has earned. */}
          <Link to="/affiliate" data-kit-button="primary">{t('statsGrowth.invite')}</Link>
        </div>
      </div>
      <p role="status" className="px-1 text-sm empty:hidden">{message}</p>

      <div data-kit-flat-skip className="grid grid-cols-1 lg:grid-cols-2 gap-3">
        {missions.map((mission, order) => (
          <MissionCard key={mission.key} mission={mission} order={order}
            label={labelOf(mission.key, mission.label)}
            period={periodOf(mission.key, mission.period)}
            formatDate={formatDate} />
        ))}
      </div>

      {/* Every rung already reached, newest first, dated from the daily history. */}
      <div data-page-bento data-kit-section className="bg-zinc-900 p-4">
        <h3 className="text-sm font-semibold text-white">{t('statsGrowth.finishedTitle')}</h3>
        
        {finished.length === 0 ? (
          <p className="pt-3 text-sm text-zinc-500">{t('statsGrowth.finishedEmpty')}</p>
        ) : (
          <ul className="mt-2 divide-y divide-[color-mix(in_srgb,currentColor_8%,transparent)]">
            {finished.map(item => (
              <li key={item.key + item.target + item.date} className="flex items-center gap-3 py-2">
                <Check aria-hidden className="h-4 w-4 shrink-0 text-zinc-400" />
                <span className="min-w-0 flex-1 text-sm text-white">
                  {t('statsGrowth.finishedItem', { target: formatCount(item.target), label: labelOf(item.key, item.label) })}
                </span>
                <span className="shrink-0 text-right text-xs text-zinc-400 tabular-nums">
                  {item.date == null
                    ? t('statsGrowth.dateUnknown')
                    : item.month
                      ? t('statsGrowth.firstSeen', { month: formatDate(item.date, true) })
                      : formatDate(item.date, false)}
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>

      <div data-on-scene data-scene-pane="bar" className="space-y-2">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 px-1 text-sm text-zinc-300">
        <Link className="underline" to="/app/meet">{t('statsGrowth.meetNew')}</Link>
        <Link className="underline" to="/app/explore">{t('statsGrowth.discover')}</Link>
        <a className="underline" href={USER_STATS_ENDPOINT}>{t('statsGrowth.source')}</a>
        <button type="button" className="underline" onClick={() => download(stats, true)}>{t('statsGrowth.csv')}</button>
        <button type="button" className="underline" onClick={() => download(stats, false)}>{t('statsGrowth.json')}</button>
      </div>
      <p className="px-1 text-[11px] text-zinc-500">{t('statsGrowth.snapshotFooter', { time: snapshotTime })}</p>
      </div>
    </>
  );
}
