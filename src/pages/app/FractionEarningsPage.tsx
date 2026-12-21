/**
 * Fraction earnings
 * =================
 * `/app/fraction-earnings` (Fractions > Portfolio > Fraction earnings): every
 * share of a post's earnings paid to the people holding its fractions, one
 * row per share. Received = what you got for fractions you hold; Paid out =
 * what your posts' holders got from your earnings. Same page as the app's
 * FractionEarningsScreen, from /api/fraction-earnings.
 *
 * Personal, so it is noindex; the share card is the Fractions one.
 */
import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import type { TFunction } from 'i18next';
import { useInfiniteQuery } from '@tanstack/react-query';
import { Loader2 } from 'lucide-react';
import { SEOHead } from '@/components/SEOHead';
import { KitButton, PageBody, PageEmpty, PageIsland, PageSection, PageTabs } from '@/components/app/page-kit/PageKit';
import { FractionPostNumber } from '@/components/app/fractions/FractionPostNumber';
import { FractionThumb } from '@/components/app/fractions/FractionThumb';
import { useAuth } from '@/contexts/AuthContext';
import { formatCount } from '@/lib/format-count';
import { profilePath } from '@/lib/profile-path';
import { tokenLabel } from '@/lib/token-label';
import { truncateAddress } from '@/lib/api/token-holders';
import {
  getFractionEarnings,
  type FractionEarning,
  type FractionEarningsRole,
} from '@/lib/api/dehub/fraction-earnings';
import { personName as nameOf } from '@/lib/person-name';

/** Money keeps exact numbers: grouped, never shortened. */
export function exactTokens(amount: string, locale: string): string {
  const [whole, frac] = String(amount || '0').split('.');
  let grouped = whole;
  try {
    grouped = BigInt(whole.replace(/^-/, '')).toLocaleString(locale);
    if (whole.startsWith('-')) grouped = `-${grouped}`;
  } catch {
    /* keep it as sent */
  }
  return frac ? `${grouped}${(0.1).toLocaleString(locale).charAt(1)}${frac}` : grouped;
}

/** Written out, not built from a template, so the language packs carry them. */
function sourceLabel(t: TFunction, source: string): string {
  if (source === 'ppv') return t('fractionEarnings.sourcePpv', { defaultValue: 'Pay-per-view' });
  if (source === 'ad') return t('fractionEarnings.sourceAd', { defaultValue: 'Ad' });
  return t('fractionEarnings.sourceTip', { defaultValue: 'Tip' });
}

function personName(p: FractionEarning['counterparty']): string {
  if (p.username) return `@${p.username}`;
  return nameOf(p, truncateAddress(p.address));
}

function shortDate(iso: string, locale: string): string {
  try {
    return new Date(iso).toLocaleDateString(locale, { day: 'numeric', month: 'short' });
  } catch {
    return iso.slice(0, 10);
  }
}

function EarningRow({ item, role, locale }: { item: FractionEarning; role: FractionEarningsRole; locale: string }) {
  const { t } = useTranslation();
  const title = item.post?.deleted
    ? t('fractionEarnings.removedPost', { defaultValue: 'Removed post' })
    : item.post?.name?.trim() || t('fractions.postNumber', { id: item.tokenId });
  const vars = {
    fractions: formatCount(item.fractions),
    supply: formatCount(item.supply),
    name: personName(item.counterparty),
  };
  const who = role === 'holder'
    ? t('fractionEarnings.fromWho', { ...vars, defaultValue: '{{fractions}} of {{supply}} · from {{name}}' })
    : t('fractionEarnings.toWho', { ...vars, defaultValue: '{{fractions}} of {{supply}} · to {{name}}' });
  return (
    <li className="flex min-h-[64px] items-center gap-3 py-2">
      <Link
        to={`/app/post/${item.tokenId}`}
        className="h-11 w-11 shrink-0 overflow-hidden rounded-lg bg-white/5"
        aria-label={title}
      >
        <FractionThumb tokenId={String(item.tokenId)} title={item.post?.name} postType={item.post?.postType} width={88} className="h-full w-full" />
      </Link>
      <div className="min-w-0 flex-1">
        <Link to={`/app/post/${item.tokenId}`} className="block truncate text-[14px] font-semibold leading-5 text-white">
          {title}
        </Link>
        {!item.post?.deleted && <FractionPostNumber title={item.post?.name} tokenId={item.tokenId} />}
        <p className="truncate text-[12px] leading-[18px] text-zinc-400">
          {sourceLabel(t, item.source)} ·{' '}
          <Link to={profilePath(item.counterparty.username || item.counterparty.address)} className="text-zinc-300">
            {who}
          </Link>
        </p>
      </div>
      <div className="shrink-0 text-right">
        <p className="text-[14px] font-semibold tabular-nums leading-5 text-white">
          {exactTokens(item.amount, locale)} <span className="text-[12px] font-medium text-zinc-400">{tokenLabel()}</span>
        </p>
        <p className="text-[12px] leading-[18px] text-zinc-400">
          <span className={`font-semibold ${item.paid ? 'text-emerald-400' : 'text-amber-400'}`}>
            {item.paid
              ? t('fractionEarnings.statusPaid', { defaultValue: 'Paid' })
              : t('fractionEarnings.statusOwed', { defaultValue: 'Owed' })}
          </span>
          {' · '}{shortDate(item.createdAt, locale)}
        </p>
      </div>
    </li>
  );
}

function Total({ label, value, unit }: { label: string; value: string; unit?: string }) {
  return (
    <div className="min-w-0 flex-1">
      <p className="truncate text-[12px] font-semibold text-zinc-400">{label}</p>
      <p className="truncate text-[20px] font-bold leading-[28px] tabular-nums text-white">{value}</p>
      {unit ? <p className="truncate text-[12px] leading-[16px] text-zinc-400">{unit}</p> : null}
    </div>
  );
}

export default function FractionEarningsPage() {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const { walletAddress, connect } = useAuth();
  const signedIn = !!walletAddress;
  const [role, setRole] = useState<FractionEarningsRole>('holder');
  const locale = i18n.language || 'en';

  const query = useInfiniteQuery({
    queryKey: ['fraction-earnings', walletAddress?.toLowerCase() ?? null, role],
    queryFn: ({ pageParam }) => getFractionEarnings(role, pageParam as string | null),
    initialPageParam: null as string | null,
    getNextPageParam: (last) => last.nextBefore,
    enabled: signedIn,
    staleTime: 30_000,
  });
  const first = query.data?.pages[0];
  const items = query.data?.pages.flatMap((p) => p.items) ?? [];
  const unit = tokenLabel();

  return (
    <div className="min-h-screen">
      <SEOHead
        title={t('fractionEarnings.seoTitle', { defaultValue: 'Fraction earnings | Riftn' })}
        description={t('fractionEarnings.seoDescription', { defaultValue: 'Every share of post earnings paid to fraction holders on Riftn: the post, the fractions held, the amount, and whether it is paid.' })}
        image="https://riftn.com/og/fractions.jpg"
        url="https://riftn.com/app/fraction-earnings"
        noindex
      />
      <div className="mx-auto max-w-3xl">
        <PageIsland
          back
          onBack={() => navigate(-1)}
          backFallback="/fractions"
          icon="fractions"
          title={t('fractionEarnings.title', { defaultValue: 'Fraction earnings' })}
          subtitle={t('fractionEarnings.subtitle', { defaultValue: 'Shares of post earnings' })}
        />
        <PageBody>
          <div className="flex flex-col gap-3">
            {!signedIn ? (
              <PageSection>
                <PageEmpty
                  icon="fractions"
                  title={t('fractionEarnings.signIn', { defaultValue: 'Sign in to see your fraction earnings' })}
                  action={<KitButton onClick={() => void connect()}>{t('fractionEarnings.signInAction', { defaultValue: 'Sign in' })}</KitButton>}
                />
              </PageSection>
            ) : (
              <>
                <PageTabs
                  value={role}
                  onChange={setRole}
                  tabs={[
                    { id: 'holder', label: t('fractionEarnings.tabReceived', { defaultValue: 'Received' }) },
                    { id: 'creator', label: t('fractionEarnings.tabPaidOut', { defaultValue: 'Paid out' }) },
                  ]}
                />
                {query.isLoading ? (
                  <div data-page-loading className="flex justify-center py-16"><Loader2 className="h-6 w-6 animate-spin text-zinc-500" /></div>
                ) : query.isError || !first ? (
                  <PageSection>
                    <PageEmpty
                      icon="fractions"
                      title={t('fractionEarnings.loadFailed', { defaultValue: "Couldn't load your fraction earnings" })}
                      action={<KitButton variant="quiet" onClick={() => void query.refetch()}>{t('common.retry', { defaultValue: 'Retry' })}</KitButton>}
                    />
                  </PageSection>
                ) : (
                  <>
                    <PageSection>
                      <div className="flex gap-3">
                        <Total
                          label={role === 'holder'
                            ? t('fractionEarnings.totalReceived', { defaultValue: 'Paid to you' })
                            : t('fractionEarnings.totalPaidOut', { defaultValue: 'Paid to holders' })}
                          value={exactTokens(first.totals.paid, locale)}
                          unit={unit}
                        />
                        <Total label={t('fractionEarnings.totalOwed', { defaultValue: 'Owed' })} value={exactTokens(first.totals.owed, locale)} unit={unit} />
                        <Total label={t('fractionEarnings.totalShares', { defaultValue: 'Shares' })} value={formatCount(first.totals.shares)} />
                      </div>
                      {first.totals.owed !== '0' ? (
                        <p className="mt-2 text-[12px] leading-[18px] text-zinc-400">
                          {t('fractionEarnings.owedNote', { defaultValue: 'Owed shares are paid as soon as the creator has the tokens. We retry every 5 minutes.' })}
                        </p>
                      ) : null}
                    </PageSection>
                    {items.length === 0 ? (
                      <PageEmpty
                        icon="fractions"
                        title={role === 'holder'
                          ? t('fractionEarnings.emptyHolderTitle', { defaultValue: 'No fraction earnings yet' })
                          : t('fractionEarnings.emptyCreatorTitle', { defaultValue: 'Nothing paid out yet' })}
                        body={role === 'holder'
                          ? t('fractionEarnings.emptyHolderBody', { defaultValue: 'When a post you hold fractions of earns a tip, your share shows up here.' })
                          : t('fractionEarnings.emptyCreatorBody', { defaultValue: 'When people hold fractions of your post, their share of its tips shows up here.' })}
                        action={<KitButton variant="quiet" onClick={() => navigate('/guide#fraction-ownership')}>{t('fractionEarnings.howItWorks', { defaultValue: 'How fractions work' })}</KitButton>}
                      />
                    ) : (
                      <PageSection
                        title={t('fractionEarnings.listTitle', { defaultValue: 'Every share' })}
                        action={<Link to="/guide#fraction-ownership" className="text-[13px] font-semibold text-zinc-300">{t('fractionEarnings.howItWorks', { defaultValue: 'How fractions work' })}</Link>}
                      >
                        <ul className="divide-y divide-white/10">
                          {items.map((item) => <EarningRow key={item.id} item={item} role={role} locale={locale} />)}
                        </ul>
                        {query.hasNextPage ? (
                          <div className="mt-3 flex justify-center">
                            <KitButton variant="quiet" onClick={() => void query.fetchNextPage()} disabled={query.isFetchingNextPage}>
                              {t('fractionEarnings.loadMore', { defaultValue: 'Load more' })}
                            </KitButton>
                          </div>
                        ) : null}
                      </PageSection>
                    )}
                  </>
                )}
              </>
            )}
          </div>
        </PageBody>
      </div>
    </div>
  );
}
