/**
 * Who tipped you, from /api/earnings/supporters: the top tipper and the latest
 * tips on Earnings > Overview, and the Supporters tab, a wall of faces that are
 * bigger the more they tipped. Somebody who tips without their name shows as
 * "Someone". The app has the same in components/Earnings/Supporters.tsx.
 */
import { useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useQuery } from '@tanstack/react-query';
import { KitButton, PageEmpty, PageRowsLoading, PageSection, PageTabs } from '@/components/app/page-kit/PageKit';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { useAuth } from '@/contexts/AuthContext';
import { openDmDock } from '@/hooks/use-dm-dock';
import { formatTimeAgo } from '@/lib/feed-utils';
import { formatCount } from '@/lib/format-count';
import { buildAvatarUrl } from '@/lib/media-url';
import { personName, personUsername, someone } from '@/lib/person-name';
import { profilePath } from '@/lib/profile-path';
import { faceSize, wallOrder } from '@/lib/earnings-insights';
import { getSupporters, type SupportersRange, type TipPerson, type TipRow, type Tipper } from '@/lib/api/dehub/earnings';
import { cn } from '@/lib/utils';
import { PostPicture } from './EarningsHighlights';

const SUB = 'text-[12px] leading-snug text-zinc-400';
const TITLE = 'text-[14px] font-semibold leading-snug text-white';
const VALUE = 'shrink-0 text-[15px] font-bold tabular-nums text-white';
const GOLD = '#e7b94a';

const nameOf = (p: TipPerson | null) => (p ? personName(p) : someone());

function useSupporters(days: SupportersRange) {
  const { walletAddress } = useAuth();
  return useQuery({
    queryKey: ['earnings-supporters', walletAddress?.toLowerCase() ?? null, days],
    queryFn: () => getSupporters(days),
    enabled: !!walletAddress,
    staleTime: 60_000,
  });
}

function useAmount() {
  const { i18n } = useTranslation();
  return (n: number) => n.toLocaleString(i18n.language || 'en', { maximumFractionDigits: 2 });
}

function Face({ person, size }: { person: TipPerson | null; size: number }) {
  if (!person) {
    return (
      <span aria-hidden className="flex shrink-0 items-center justify-center rounded-avatar border border-dashed border-white/40 bg-white/5 font-bold text-white" style={{ width: size, height: size, fontSize: size * 0.4 }}>?</span>
    );
  }
  const src = buildAvatarUrl(person.address, person.avatarImageUrl || undefined);
  return (
    <Avatar style={{ width: size, height: size }}>
      {src ? <AvatarImage src={src} alt="" /> : null}
      <AvatarFallback style={{ fontSize: size * 0.4 }}>{nameOf(person).slice(0, 1).toUpperCase()}</AvatarFallback>
    </Avatar>
  );
}

/** The gold frame and tag of whoever tipped most. */
function TopFrame({ children }: { children: ReactNode }) {
  const { t } = useTranslation();
  return (
    <span className="relative inline-flex shrink-0 rounded-avatar p-[3px]" style={{ background: GOLD }}>
      {children}
      <span className="absolute -bottom-2 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-[6px] px-1.5 py-0.5 text-[11px] font-bold leading-tight" style={{ background: GOLD, color: '#17120a' }}>{t('supporters.top', 'Top')}</span>
    </span>
  );
}

function Name({ person, className }: { person: TipPerson | null; className?: string }) {
  const username = person ? personUsername(person) : '';
  return username
    ? <Link to={profilePath(username)} className={cn('block truncate text-white', className)}>{nameOf(person)}</Link>
    : <span className={cn('block truncate text-white', className)}>{nameOf(person)}</span>;
}

function Thank({ person }: { person: TipPerson | null }) {
  const { t } = useTranslation();
  if (!person) return null;
  return (
    <KitButton
      variant="quiet"
      onClick={() => openDmDock({ address: person.address, username: personUsername(person) || undefined, displayName: nameOf(person), avatarUrl: buildAvatarUrl(person.address, person.avatarImageUrl || undefined) || undefined })}
    >
      {t('earningsInsights.thank', 'Thank')}
    </KitButton>
  );
}

function useTally() {
  const { t } = useTranslation();
  const amount = useAmount();
  return (p: Tipper) => t('supporters.tally', { defaultValue: 'Tips: {{n}} · {{amount}} tokens', n: formatCount(p.tips), amount: amount(p.amount) });
}

const Row = ({ lead, title, body, value }: { lead: ReactNode; title: ReactNode; body: string; value: string }) => (
  <li className="flex min-h-[44px] items-center gap-3 border-t border-white/10 py-2.5 first:border-t-0 first:pt-0 last:pb-0">
    {lead}
    <span className="min-w-0 flex-1">
      <span className={cn('block', TITLE)}>{title}</span>
      <span className={cn('mt-0.5 block truncate', SUB)}>{body}</span>
    </span>
    <span className={VALUE}>{value}</span>
  </li>
);

/** Overview: who tipped most in 30 days, and the five newest tips with their posts. Nothing until somebody tips. */
export function TippersOverview({ onAll }: { onAll: () => void }) {
  const { t } = useTranslation();
  const amount = useAmount();
  const tally = useTally();
  const { data } = useSupporters('30');
  const top = data?.people[0];
  if (!top) return null;
  return (
    <>
      <PageSection>
        <div data-top-tipper className="relative flex items-center gap-4 overflow-hidden rounded-[12px] border p-3.5" style={{ borderColor: 'rgba(231,185,74,.45)', background: 'rgba(231,185,74,.13)' }}>
          <TopFrame><Face person={top.person} size={52} /></TopFrame>
          <div className="min-w-0 flex-1">
            <p className={SUB}>{t('supporters.topTipper', 'Your top tipper, last 30 days')}</p>
            <Name person={top.person} className="mt-0.5 text-[17px] font-bold leading-6" />
            <p className={SUB}>{tally(top)}</p>
          </div>
          <Thank person={top.person} />
        </div>
      </PageSection>
      <PageSection
        title={t('supporters.latest', 'Latest tips')}
        action={<button type="button" onClick={onAll} className="-my-3 min-h-[44px] px-1 text-[13px] font-semibold text-white">{t('supporters.seeAll', 'See all')}</button>}
      >
        <ul data-latest-tips>
          {data.latest.map((tip) => (
            <Row
              key={tip.id}
              lead={(
                <span className="relative shrink-0">
                  <Face person={tip.person} size={40} />
                  {tip.post ? <span className="absolute -bottom-1 -end-1.5 h-5 w-5 overflow-hidden rounded-[5px] bg-zinc-900"><PostPicture post={tip.post} /></span> : null}
                </span>
              )}
              title={<Name person={tip.person} />}
              body={tip.post?.name ? t('supporters.onPost', { defaultValue: 'On "{{post}}" · {{when}}', post: tip.post.name, when: formatTimeAgo(tip.at) }) : formatTimeAgo(tip.at)}
              value={`+${amount(tip.amount)}`}
            />
          ))}
        </ul>
      </PageSection>
    </>
  );
}

function TheirTips({ who, top }: { who: Tipper; top: boolean }) {
  const { t } = useTranslation();
  const amount = useAmount();
  return (
    <PageSection>
      <div className="mb-3 flex items-center gap-3" data-supporter>
        <Face person={who.person} size={44} />
        <div className="min-w-0 flex-1">
          <Name person={who.person} className="text-[16px] font-bold leading-6" />
          <p className={SUB}>
            {[top ? t('supporters.topSupporter', 'Top supporter') : null, who.person ? null : t('supporters.nameless', 'Prefers not to be named'), t('supporters.tips', { defaultValue: 'Tips: {{n}}', n: formatCount(who.tips) })].filter(Boolean).join(' · ')}
          </p>
        </div>
        <span className="text-[20px] font-bold tabular-nums text-white">{amount(who.amount)}</span>
      </div>
      <ul>
        {who.recent.map((tip: TipRow) => (
          <Row
            key={tip.id}
            lead={<span className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-[8px] bg-white/5">{tip.post ? <PostPicture post={tip.post} /> : <Face person={who.person} size={40} />}</span>}
            title={tip.post
              ? <Link to={`/app/post/${tip.post.tokenId}`} className="block truncate text-white">{tip.post.name || t('fractions.postNumber', { defaultValue: 'Post #{{id}}', id: tip.post.tokenId })}</Link>
              : t('supporters.tip', 'Tip')}
            body={formatTimeAgo(tip.at)}
            value={`+${amount(tip.amount)}`}
          />
        ))}
      </ul>
      {who.person ? <div className="mt-3"><Thank person={who.person} /></div> : null}
    </PageSection>
  );
}

export function SupportersTab() {
  const { t } = useTranslation();
  const [days, setDays] = useState<SupportersRange>('30');
  const [picked, setPicked] = useState<string | null>(null);
  const { data, isLoading, isError, refetch } = useSupporters(days);
  const people = data?.people ?? [];
  const who = people.find((p) => p.id === picked) ?? people[0];
  return (
    <div className="flex flex-col gap-3" data-supporters>
      <PageSection
        title={t('supporters.tab', 'Supporters')}
        action={data && data.total > 0 ? <span className={SUB}>{t('supporters.people', { defaultValue: 'People: {{n}}', n: formatCount(data.total) })}</span> : undefined}
      >
        <PageTabs
          size="sm"
          value={days}
          onChange={setDays}
          tabs={[
            { id: '7' as const, label: t('earnings.last7', '7 days') },
            { id: '30' as const, label: t('earnings.last30', '30 days') },
            { id: 'all' as const, label: t('earnings.allTime', 'All time') },
          ]}
        />
        {isLoading ? <PageRowsLoading rows={3} /> : isError || !data ? (
          <PageEmpty icon="stats" title={t('supporters.loadFailed', "Couldn't load your supporters")} action={<KitButton variant="quiet" onClick={() => void refetch()}>{t('common.retry', 'Retry')}</KitButton>} />
        ) : !people.length ? (
          <p className="pt-4 text-[13px] text-zinc-400">{t('supporters.empty', 'Nobody tipped in this time. People who tip you show up here.')}</p>
        ) : (
          <>
            <div className="mx-auto flex max-w-[440px] flex-wrap items-center justify-center gap-4 pb-3 pt-5">
              {wallOrder(people).map((p) => {
                const size = faceSize(p.amount, people[0].amount);
                const face = <Face person={p.person} size={size} />;
                const on = p.id === who?.id;
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => setPicked(p.id)}
                    aria-pressed={on}
                    aria-label={nameOf(p.person)}
                    title={nameOf(p.person)}
                    className={cn('flex min-h-[44px] min-w-[44px] items-center justify-center transition-[opacity,transform] duration-150 active:scale-[0.97]', !on && 'opacity-70')}
                  >
                    {p === people[0] ? <TopFrame>{face}</TopFrame> : face}
                  </button>
                );
              })}
            </div>
            <p className={cn('mt-1 text-center', SUB)}>{t('supporters.hint', 'A bigger picture means more tips. Tap one to see theirs.')}</p>
          </>
        )}
      </PageSection>
      {who ? <TheirTips who={who} top={who === people[0]} /> : null}
      <p className={cn('px-4', SUB)}>{t('supporters.onlyYou', 'Only you can see this page.')}</p>
    </div>
  );
}
