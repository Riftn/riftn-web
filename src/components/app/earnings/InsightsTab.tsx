/**
 * The Insights tab on Earnings: which kind of post does best, when to post,
 * the spikes and dips of the week with a switch to be told about them, and the
 * people who support you most. From /api/earnings/insights; the app has the
 * same tab in components/Earnings/InsightsTab.tsx.
 */
import type { ComponentType, ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import type { TFunction } from 'i18next';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import Clock from '@/components/ui/cut-icons/clock';
import Edit from '@/components/ui/cut-icons/edit';
import Images from '@/components/ui/cut-icons/images';
import Live from '@/components/ui/cut-icons/live';
import Music from '@/components/ui/cut-icons/music';
import Trending from '@/components/ui/cut-icons/trending';
import Video from '@/components/ui/cut-icons/video';
import { KitButton, PageEmpty, PageRowsLoading, PageSection } from '@/components/app/page-kit/PageKit';
import { Switch } from '@/components/ui/switch';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { useAuth } from '@/contexts/AuthContext';
import { openDmDock } from '@/hooks/use-dm-dock';
import { formatCount } from '@/lib/format-count';
import { buildAvatarUrl } from '@/lib/media-url';
import { profilePath } from '@/lib/profile-path';
import { personName, personUsername } from '@/lib/person-name';
import { kindMultiples, timesText, type PostKind } from '@/lib/earnings-insights';
import { getEarningsInsights, setEarningsAlerts, type EarningsInsights, type InsightsPerson, type InsightsSwing } from '@/lib/api/dehub/earnings';
import { cn } from '@/lib/utils';
import { PostPicture, dayText, hourText, weekdayName } from './EarningsHighlights';

const SUB = 'text-[12px] leading-snug text-zinc-400';
const TITLE = 'text-[14px] font-semibold leading-snug text-white';

const KIND_ICON: Record<PostKind, ComponentType<{ className?: string }>> = { video: Video, live: Live, photo: Images, music: Music, text: Edit };
/** Written out, not built from a template, so the language packs carry them. */
function kindLabel(t: TFunction, kind: PostKind): string {
  switch (kind) {
    case 'live': return t('earningsInsights.live', 'Lives');
    case 'photo': return t('earningsInsights.photo', 'Photos');
    case 'music': return t('earningsInsights.music', 'Music');
    case 'text': return t('earningsInsights.text', 'Text');
    default: return t('earningsInsights.video', 'Videos');
  }
}

function Row({ lead, title, body, end }: { lead: ReactNode; title: ReactNode; body: string; end?: ReactNode }) {
  return (
    <li className="flex items-center gap-3 border-t border-white/10 py-2.5 first:border-t-0 first:pt-0 last:pb-0">
      {lead}
      <span className="min-w-0 flex-1">
        <span className={cn('block', TITLE)}>{title}</span>
        <span className={cn('mt-0.5 line-clamp-2', SUB)}>{body}</span>
      </span>
      {end}
    </li>
  );
}
const Tile = ({ children }: { children: ReactNode }) => (
  <span className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-[8px] bg-white/5 text-white">{children}</span>
);

function Works({ works }: { works: EarningsInsights['works'] }) {
  const { t } = useTranslation();
  // Money when any kind earned something, else views.
  const byMoney = works.some((w) => w.earned > 0);
  const result = kindMultiples(works.map((w) => ({ kind: w.kind, value: byMoney ? w.earned : w.views })));
  return (
    <PageSection title={t('earningsInsights.works', 'What works for you')}>
      {!result ? <p className="text-[13px] text-zinc-400">{t('earningsInsights.worksEmpty', 'Post two or more of different kinds and see which does best.')}</p> : (
        <>
          <p className={cn('mb-3', SUB)}>
            {byMoney
              ? t('earningsInsights.worksEarned', { defaultValue: 'Average earned per post. {{kind}} = 1x', kind: kindLabel(t, result.base) })
              : t('earningsInsights.worksViews', { defaultValue: 'Average views per post. {{kind}} = 1x', kind: kindLabel(t, result.base) })}
          </p>
          <ul className="space-y-2.5">
            {result.rows.map((r, i) => {
              const Icon = KIND_ICON[r.kind];
              return (
                <li key={r.kind} className="flex items-center gap-3 text-white">
                  <Icon className="h-5 w-5 shrink-0" />
                  <span className="w-[76px] truncate text-[13px] font-semibold">{kindLabel(t, r.kind)}</span>
                  <span aria-hidden className="relative h-2.5 min-w-0 flex-1 overflow-hidden rounded-[3px]">
                    <span className="absolute inset-0 bg-white opacity-5" />
                    <span className={cn('absolute inset-y-0 start-0 rounded-[3px] bg-white', i > 0 && 'opacity-45')} style={{ width: `${Math.max(1, r.share * 100)}%` }} />
                  </span>
                  <span className="w-11 shrink-0 text-end text-[13px] font-bold tabular-nums">{timesText((r.times - 1) * 100)}</span>
                </li>
              );
            })}
          </ul>
        </>
      )}
    </PageSection>
  );
}

function BestTime({ slots }: { slots: EarningsInsights['slots'] }) {
  const { t, i18n } = useTranslation();
  const locale = i18n.language || 'en';
  const max = Math.max(1, ...slots.grid.flat());
  return (
    <PageSection title={t('earningsInsights.bestTime', 'Best time to post')}>
      <p className={TITLE}>
        {slots.best
          ? t('earningsInsights.bestSlot', { defaultValue: '{{day}} around {{time}} is your best slot', day: weekdayName(slots.best.day, locale, 'long'), time: hourText(slots.best.hour, locale) })
          : t('earningsInsights.slotsEmpty', 'Not enough views yet to name a best time.')}
      </p>
      <p className={cn('mb-3 mt-0.5', SUB)}>{t('earningsInsights.slotsNote', 'When people watched your posts in the last 90 days')}</p>
      {slots.total > 0 ? (
        <div aria-hidden data-best-time className="grid items-center gap-1" style={{ gridTemplateColumns: 'minmax(32px, auto) repeat(8, minmax(0, 1fr))' }}>
          {slots.grid.map((row, day) => [
            <span key={day} className={cn('pe-1', SUB)}>{weekdayName(day, locale, 'short')}</span>,
            ...row.map((n, block) => (
              <span key={`${day}-${block}`} className="relative h-5 rounded-[4px] text-white sm:h-6">
                <span className="absolute inset-0 rounded-[4px] bg-white" style={{ opacity: 0.05 + 0.9 * (n / max) }} />
                {slots.best?.day === day && slots.best.hour === block * 3 ? <span className="absolute -inset-[3px] rounded-[7px] border-2 border-current" /> : null}
              </span>
            )),
          ])}
          <span />
          {Array.from({ length: 8 }, (_, b) => (
            <span key={b} className="text-[11px] leading-snug text-zinc-400">{b % 2 ? '' : <span className="whitespace-nowrap">{hourText(b * 3, locale)}</span>}</span>
          ))}
        </div>
      ) : null}
    </PageSection>
  );
}

function swingTitle(t: TFunction, s: InsightsSwing, today: string, locale: string): string {
  const earned = s.metric === 'earned';
  if (s.kind === 'down') return earned ? t('earningsInsights.earnedDown', 'Earnings are quieter than usual') : t('earningsInsights.viewsDown', 'Views are quieter than usual');
  const times = timesText(s.pct);
  if (s.date === today) {
    return earned
      ? t('earningsInsights.earnedUpToday', { defaultValue: 'Earnings up {{times}} today', times })
      : t('earningsInsights.viewsUpToday', { defaultValue: 'Views up {{times}} today', times });
  }
  const day = dayText(s.date, locale, { weekday: 'long' });
  return earned
    ? t('earningsInsights.earnedUpDay', { defaultValue: 'Earnings up {{times}} on {{day}}', times, day })
    : t('earningsInsights.viewsUpDay', { defaultValue: 'Views up {{times}} on {{day}}', times, day });
}

const localDay = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

function Alerts({ alerts, tz, queryKey }: { alerts: EarningsInsights['alerts']; tz: string; queryKey: readonly unknown[] }) {
  const { t, i18n } = useTranslation();
  const locale = i18n.language || 'en';
  const client = useQueryClient();
  const today = localDay(new Date());
  const put = (on: boolean) => client.setQueryData<EarningsInsights>(queryKey, (old) => (old ? { ...old, alerts: { ...old.alerts, on } } : old));
  const save = useMutation({
    mutationFn: (on: boolean) => setEarningsAlerts(on, tz),
    onMutate: put,
    onError: (_e, on) => {
      put(!on);
      toast.error(t('earningsInsights.alertsFailed', "Couldn't change alerts"));
    },
  });
  const lastPost = alerts.lastPostAt ? localDay(new Date(alerts.lastPostAt)) : null;
  const stale = lastPost && Date.parse(today) - Date.parse(lastPost) >= 2 * 86_400_000 ? lastPost : null;
  return (
    <PageSection title={t('earningsInsights.alerts', 'Alerts')}>
      <ul>
        {alerts.items.length ? alerts.items.map((s) => {
          const up = s.kind === 'up';
          const post = s.post && !s.post.deleted ? s.post : null;
          return (
            <Row
              key={`${s.metric}-${s.kind}-${s.date}`}
              lead={<Tile>{post ? <PostPicture post={post} /> : up ? <Trending className="h-5 w-5" /> : <Clock className="h-5 w-5" />}</Tile>}
              title={swingTitle(t, s, today, locale)}
              body={up
                ? post?.name?.trim()
                  ? t('earningsView.bestDayPost', { defaultValue: 'Mostly from "{{post}}"', post: post.name.trim() })
                  : t('earningsInsights.againstUsual', 'Against your usual day')
                : stale
                  ? t('earningsInsights.noPostSince', { defaultValue: 'No new post since {{day}}', day: dayText(stale, locale, { weekday: 'long', day: 'numeric', month: 'short' }) })
                  : t('earningsInsights.lastDays', 'The last 3 days against your usual')}
              end={<span className={cn('shrink-0 text-[13px] font-semibold tabular-nums', up ? 'text-emerald-400' : 'text-red-400')}>{up ? '▲' : '▼'} {Math.abs(s.pct) > 999 ? '999+' : Math.abs(s.pct)}%</span>}
            />
          );
        }) : <li className="pb-2.5 text-[13px] text-zinc-400">{t('earningsInsights.calm', 'No spikes or dips this week.')}</li>}
        <li className="flex min-h-[44px] items-center justify-between gap-3 border-t border-white/10 pt-2.5">
          <span className="min-w-0">
            <span id="earnings-alerts" className={cn('block', TITLE)}>{t('earningsInsights.tellMe', 'Tell me when it happens')}</span>
            <span className={cn('mt-0.5 block', SUB)}>{t('earningsInsights.tellMeSub', 'One alert a day at most')}</span>
          </span>
          <Switch checked={alerts.on} disabled={save.isPending} onCheckedChange={(on) => save.mutate(on)} aria-labelledby="earnings-alerts" />
        </li>
      </ul>
    </PageSection>
  );
}

/** "Tips: 14 · Comments: 9": the two things they did most. */
function whatTheyDid(t: TFunction, p: InsightsPerson): string {
  const all: Array<[string, number]> = [
    [t('earningsInsights.tips', 'Tips'), p.tips],
    [t('earningsInsights.fractions', 'Fractions'), p.fractions],
    [t('earningsInsights.unlocks', 'Unlocks'), p.unlocks],
    [t('earningsInsights.reposts', 'Reposts'), p.reposts],
    [t('earningsInsights.comments', 'Comments'), p.comments],
    [t('earningsInsights.likes', 'Likes'), p.likes],
  ];
  return all.filter(([, n]) => n > 0).slice(0, 2).map(([label, n]) => `${label}: ${formatCount(n)}`).join(' · ');
}

function People({ people }: { people: InsightsPerson[] }) {
  const { t, i18n } = useTranslation();
  return (
    <PageSection title={t('earningsInsights.people', 'Your top people')} action={<span className={SUB}>{t('earningsInsights.peopleSub', 'Last 30 days')}</span>}>
      {!people.length ? <p className="text-[13px] text-zinc-400">{t('earningsInsights.peopleEmpty', 'People who tip, comment and repost show up here.')}</p> : (
        <ul data-top-people>
          {people.map((p) => {
            const name = personName(p);
            const username = personUsername(p);
            const avatar = buildAvatarUrl(p.address, p.avatarImageUrl || undefined);
            return (
              <Row
                key={p.address}
                lead={(
                  <Avatar className="h-10 w-10 shrink-0">
                    {avatar ? <AvatarImage src={avatar} alt="" /> : null}
                    <AvatarFallback>{name.slice(0, 1).toUpperCase()}</AvatarFallback>
                  </Avatar>
                )}
                title={username ? <Link to={profilePath(username)} className="block truncate text-white">{name}</Link> : <span className="block truncate">{name}</span>}
                body={whatTheyDid(t, p)}
                end={(
                  <span className="flex shrink-0 items-center gap-3">
                    {p.earned > 0 ? <span className="text-[15px] font-bold tabular-nums text-white">+{p.earned.toLocaleString(i18n.language || 'en', { maximumFractionDigits: 2 })}</span> : null}
                    <KitButton variant="quiet" onClick={() => openDmDock({ address: p.address, username: username || undefined, displayName: name, avatarUrl: avatar || undefined })}>
                      {t('earningsInsights.thank', 'Thank')}
                    </KitButton>
                  </span>
                )}
              />
            );
          })}
        </ul>
      )}
    </PageSection>
  );
}

export function InsightsTab({ tz }: { tz: string }) {
  const { t } = useTranslation();
  const { walletAddress } = useAuth();
  const queryKey = ['earnings-insights', walletAddress?.toLowerCase() ?? null, tz] as const;
  const { data, isLoading, isError, refetch } = useQuery({
    queryKey,
    queryFn: () => getEarningsInsights(tz),
    enabled: !!walletAddress,
    staleTime: 5 * 60_000,
  });
  if (isLoading) return <PageSection><PageRowsLoading /></PageSection>;
  if (isError || !data) {
    return (
      <PageSection>
        <PageEmpty
          icon="stats"
          title={t('earningsInsights.loadFailed', "Couldn't load your insights")}
          action={<KitButton variant="quiet" onClick={() => void refetch()}>{t('common.retry', 'Retry')}</KitButton>}
        />
      </PageSection>
    );
  }
  return (
    <div className="flex flex-col gap-3" data-insights-tab>
      <Works works={data.works} />
      <BestTime slots={data.slots} />
      <Alerts alerts={data.alerts} tz={tz} queryKey={queryKey} />
      <People people={data.people} />
    </div>
  );
}
