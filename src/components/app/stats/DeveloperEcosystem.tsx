/**
 * Stats > Developer ecosystem: what the community asked for and got built,
 * who had the ideas, what is answering right now and the latest release.
 * Every figure is live; nothing here is a sample.
 */
import type { ReactNode } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { TrendChart } from '@/components/app/charts/TrendChart';
import { KitButton, PageSection } from '@/components/app/page-kit/PageKit';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { SERVICES, useLatestRelease, useServiceStatus, useShippedRequests, type EcosystemPerson } from '@/hooks/use-dev-ecosystem';
import { formatCount } from '@/lib/format-count';
import { buildAvatarUrl } from '@/lib/media-url';
import { personHandle, someone } from '@/lib/person-name';
import { profilePath } from '@/lib/profile-path';
import { cn } from '@/lib/utils';

const ROW = 'flex items-center gap-3 border-t border-[var(--kit-hairline)] py-2.5 first:border-t-0';

export function DeveloperEcosystem({ children }: { children?: ReactNode }) {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const { data: shipped } = useShippedRequests();
  const { data: status } = useServiceStatus();
  const { data: release } = useLatestRelease();
  const day = (at: number, weekday?: 'short') => new Date(at).toLocaleDateString(i18n.language, { weekday, day: 'numeric', month: 'short' });
  const services = {
    site: t('stats.dev.site', { defaultValue: 'Website' }),
    api: t('stats.dev.api', { defaultValue: 'API' }),
    mcp: t('stats.dev.mcp', { defaultValue: 'AI agent connection (MCP)' }),
  };
  const chart = t('stats.dev.shippedChart', { defaultValue: 'Shipped per day' });

  return (
    <>
      <PageSection title={t('stats.dev.shippedTitle', { defaultValue: 'Requests shipped' })}>
        <div className="min-h-9 text-[28px] font-bold leading-9 tabular-nums text-white">{shipped ? formatCount(shipped.total) : null}</div>
        <div className="min-h-5 text-[13px] text-zinc-400">
          {shipped ? t('stats.dev.shippedLast30', { defaultValue: '{{n}} in the last 30 days', n: formatCount(shipped.lastMonth) }) : null}
        </div>
        {/* The chart's own height, so nothing below moves when it arrives. */}
        <div className="mt-3 min-h-36">
          {shipped ? (
            <TrendChart
              kind="bars"
              label={chart}
              parts={[chart]}
              points={shipped.days.map(entry => ({ tick: day(entry.day), title: day(entry.day, 'short'), values: [entry.shipped] }))}
            />
          ) : null}
        </div>
      </PageSection>

      {shipped?.recent.length ? (
        <PageSection title={t('stats.dev.justShipped', { defaultValue: 'Just shipped' })}>
          <div>
            {shipped.recent.map(item => (
              <Link key={item.id} to={`/app/features?feature=${item.id}`} className={ROW}>
                <Face person={item.by} />
                <span className="min-w-0 flex-1">
                  <span className="line-clamp-2 text-[14px] font-semibold leading-snug text-white">{item.title}</span>
                  <span className="mt-0.5 block truncate text-[12px] text-zinc-400">
                    {t('stats.dev.askedBy', { defaultValue: 'Asked for by {{name}}', name: personHandle(item.by, someone()) })}
                  </span>
                </span>
              </Link>
            ))}
          </div>
          <KitButton variant="quiet" className="mt-3 w-full" onClick={() => navigate('/app/features')}>
            {t('stats.dev.openBuild', { defaultValue: 'Open Build' })}
          </KitButton>
        </PageSection>
      ) : null}

      {shipped?.makers.length ? (
        <PageSection title={t('stats.dev.makers', { defaultValue: 'Top idea makers' })}>
          <p className="-mt-2 mb-1 text-[12px] text-zinc-400">{t('stats.dev.makersHint', { defaultValue: 'Ideas shipped in the last 30 days' })}</p>
          <div>
            {shipped.makers.map(maker => (
              <Link key={maker.wallet} to={profilePath(maker.username ?? maker.wallet)} className={ROW}>
                <Face person={maker} />
                <span className="min-w-0 flex-1 truncate text-[14px] font-semibold text-white">{personHandle(maker, someone())}</span>
                <span className="text-[14px] font-bold tabular-nums text-white">{formatCount(maker.shipped)}</span>
              </Link>
            ))}
          </div>
        </PageSection>
      ) : null}

      <PageSection
        title={!status
          ? t('stats.dev.statusChecking', { defaultValue: 'Checking' })
          : Object.values(status).every(check => check.ok)
            ? t('stats.dev.statusOk', { defaultValue: 'Everything is running' })
            : t('stats.dev.statusBad', { defaultValue: 'Something is not answering' })}
      >
        <div>
          {SERVICES.map(({ id, address }) => {
            const check = status?.[id];
            return (
              <div key={id} className={ROW}>
                <span className={cn('h-2 w-2 shrink-0 rounded-full', !check ? 'bg-zinc-500' : check.ok ? 'bg-green-500' : 'bg-red-500')} />
                <span className="min-w-0 flex-1">
                  <span className="block text-[14px] font-semibold text-white">{services[id]}</span>
                  <span className="block truncate text-[12px] text-zinc-400">{address}</span>
                </span>
                <span className="shrink-0 text-[12px] tabular-nums text-zinc-400">
                  {!check
                    ? t('stats.dev.checking', { defaultValue: 'Checking' })
                    : check.ok
                      ? t('stats.dev.working', { defaultValue: 'Working · {{ms}} ms', ms: check.ms })
                      : t('stats.dev.down', { defaultValue: 'Not answering' })}
                </span>
              </div>
            );
          })}
        </div>
      </PageSection>

      {/* Clear of the line that closes the section above on the flat themes. */}
      <div aria-hidden data-kit-flat-skip className="h-2" />
      {children}

      {release ? (
        <PageSection
          title={t('stats.dev.latestRelease', { defaultValue: 'Latest release' })}
          action={<span className="text-[12px] tabular-nums text-zinc-400">{release.revision}</span>}
        >
          <p className="text-[14px] font-semibold leading-snug text-white">{release.note}</p>
        </PageSection>
      ) : null}
    </>
  );
}

function Face({ person }: { person: EcosystemPerson }) {
  const name = personHandle(person, someone());
  return (
    <Avatar className="h-8 w-8 shrink-0">
      <AvatarImage src={buildAvatarUrl(person.wallet, person.avatar || undefined) || undefined} alt="" className="object-cover" />
      <AvatarFallback>{name.replace('@', '').charAt(0).toUpperCase()}</AvatarFallback>
    </Avatar>
  );
}
