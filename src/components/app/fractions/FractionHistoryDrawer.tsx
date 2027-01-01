/**
 * Fraction ownership history as a family tree: the creator on top, a branch
 * to everyone who ever got some, each line labelled with when, how many and
 * the price paid. People who sold out stay in the tree, greyed.
 */
import { PageRowsLoading } from '@/components/app/page-kit/PageRowsLoading';
import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import type { TFunction } from 'i18next';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { Drawer, DrawerContent, DrawerDescription, DrawerHeader, DrawerTitle } from '@/components/ui/drawer';
import { getFractionHistory, type FractionHistoryNode, type FractionMove } from '@/lib/api/dehub/fraction-history';
import { buildAvatarUrl, deviceWidth } from '@/lib/media-url';
import { profilePath } from '@/lib/profile-path';
import { personName } from '@/lib/person-name';
import { truncateAddress } from '@/lib/api/token-holders';
import { TOTAL_FRACTIONS } from '@/lib/api/token-holders';
import { formatCount } from '@/lib/format-count';
import { cn } from '@/lib/utils';
import { shortDay } from '@/lib/short-date';

const nameOf = (n: FractionHistoryNode) => personName(n, truncateAddress(n.address));

function moveLabel(m: FractionMove, t: TFunction, copies: boolean): string {
  const date = shortDay(m.at);
  const amountText = copies ? formatCount(m.quantity) : t('fractionHistory.count', { count: m.quantity, formatted: formatCount(m.quantity), defaultValue: '{{formatted}} fractions' });
  const how = m.kind === 'trade'
    ? m.pricePerFraction != null && m.pricePerFraction > 0
      ? t('fractionHistory.boughtAt', { price: formatCount(m.pricePerFraction), defaultValue: 'bought at {{price}} tokens each' })
      : t('fractionHistory.claimedFree', 'claimed free')
    : m.kind === 'gift'
      ? t('fractionHistory.gift', 'gift')
      : m.kind === 'swap'
        ? t('fractionHistory.swap', 'card swap')
        : t('fractionHistory.transfer', 'transfer');
  return `${date} · ${amountText} · ${how}`;
}

function Face({ node, size = 36 }: { node: FractionHistoryNode; size?: number }) {
  const src = buildAvatarUrl(node.address, node.avatar, deviceWidth(size));
  return src ? (
    <img src={src} alt="" loading="lazy" style={{ width: size, height: size }} className="shrink-0 rounded-lg bg-white/5 object-cover" />
  ) : (
    <span style={{ width: size, height: size }} className="flex shrink-0 items-center justify-center rounded-lg bg-white/10 text-sm font-semibold text-white">
      {nameOf(node).replace(/^0x/i, '').charAt(0).toUpperCase() || '?'}
    </span>
  );
}

function Branch({ node, kids, supply, isCreator, known }: {
  node: FractionHistoryNode;
  kids: Map<string, FractionHistoryNode[]>;
  supply: number;
  isCreator?: boolean;
  known: boolean;
}) {
  const { t } = useTranslation();
  // An NFT's copies: a plain number, without the word fractions.
  const copies = supply !== TOTAL_FRACTIONS;
  const children = kids.get(node.address) ?? [];
  const former = known && node.balance <= 0;
  const extra = node.received.slice(1);
  return (
    <li className="relative">
      {node.via && (
        <p className="mb-1 text-[11px] text-white/50" data-history-line>{moveLabel(node.via, t, copies)}</p>
      )}
      {!node.via && !isCreator && (
        <p className="mb-1 text-[11px] text-white/40">{t('fractionHistory.noRecord', 'arrival not recorded')}</p>
      )}
      <Link
        to={profilePath(node.username || node.address)}
        className={cn('flex items-center gap-3 py-2', former && 'opacity-45')}
        data-history-node={former ? 'former' : 'holder'}
      >
        <Face node={node} />
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-medium text-white">{nameOf(node)}</p>
          <p className="text-xs text-white/60">
            {isCreator ? `${t('fractionHistory.creator', 'Creator')} · ` : ''}
            {!known
              ? t('fractionHistory.balanceUnknown', 'balance unavailable')
              : former
                ? t('fractionHistory.soldOut', 'no longer holds any')
                : t('fractionHistory.holds', { count: node.balance, formatted: formatCount(node.balance), pct: Math.round((node.balance / supply) * 1000) / 10, defaultValue: 'holds {{formatted}} ({{pct}}%)' })}
          </p>
        </div>
      </Link>
      {extra.length > 0 && (
        <ul className="mt-1 space-y-0.5 pl-3">
          {extra.map((m, i) => (
            <li key={i} className="text-[11px] text-white/40">
              {t('fractionHistory.alsoFrom', { line: moveLabel(m, t, copies), defaultValue: 'also: {{line}}' })}
            </li>
          ))}
        </ul>
      )}
      {children.length > 0 && (
        <ul className="ml-4 mt-2 space-y-3 border-l border-white/15 pl-4">
          {children.map((c) => (
            <Branch key={c.address} node={c} kids={kids} supply={supply} known={known} />
          ))}
        </ul>
      )}
    </li>
  );
}

export function FractionHistoryDrawer({ tokenId, open, onOpenChange }: { tokenId: number | string; open: boolean; onOpenChange: (open: boolean) => void }) {
  const { t } = useTranslation();
  const { data, isLoading } = useQuery({
    queryKey: ['fraction-history', String(tokenId)],
    queryFn: () => getFractionHistory(tokenId),
    enabled: open,
    staleTime: 30_000,
    retry: 1,
  });

  const { root, kids } = useMemo(() => {
    const kids = new Map<string, FractionHistoryNode[]>();
    let root: FractionHistoryNode | undefined;
    for (const n of data?.nodes ?? []) {
      if (!n.parent) { root = n; continue; }
      const list = kids.get(n.parent) ?? [];
      list.push(n);
      kids.set(n.parent, list);
    }
    for (const list of kids.values()) list.sort((a, b) => (a.via?.at ?? '~').localeCompare(b.via?.at ?? '~'));
    return { root, kids };
  }, [data]);

  return (
    <Drawer open={open} onOpenChange={onOpenChange}>
      <DrawerContent column glass className="px-4 pb-8">
        <DrawerHeader className="px-0">
          <DrawerTitle className="text-white">{t('fractionHistory.title', 'Ownership history')}</DrawerTitle>
          <DrawerDescription className="sr-only">
            {t('fractionHistory.hint', 'Every hand these fractions passed through. Greyed people sold out.')}
          </DrawerDescription>
        </DrawerHeader>
        <div className="min-h-0 flex-1 overflow-y-auto pb-2">
          {isLoading ? (
            <PageRowsLoading rows={5} round />
          ) : !data || !root ? (
            <p className="py-8 text-center text-sm text-white/60">{t('fractionHistory.unavailable', "History isn't available for this post right now.")}</p>
          ) : (
            <>
              <ul className="space-y-3">
                <Branch node={root} kids={kids} supply={data.supply} isCreator known={data.balancesKnown} />
              </ul>
              {data.untracked > 0 && (
                <p className="mt-4 text-xs text-white/50">
                  {data.supply !== TOTAL_FRACTIONS
                    ? t('fractionHistory.untrackedCopies', { formatted: formatCount(data.untracked), defaultValue: 'Moved outside Riftn: {{formatted}}' })
                    : t('fractionHistory.untracked', { count: data.untracked, formatted: formatCount(data.untracked), defaultValue: '{{formatted}} fractions moved outside Riftn, so we can’t show where they went.' })}
                </p>
              )}
            </>
          )}
        </div>
      </DrawerContent>
    </Drawer>
  );
}
