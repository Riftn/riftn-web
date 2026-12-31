/** Who owns an NFT or a post's fractions: everyone holding some now, then people who used to. */
import { useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { getFractionHistory } from '@/lib/api/dehub/fraction-history';
import { ownerRows, type OwnerRow } from '@/lib/owner-rows';
import { usePersonLookup } from '@/hooks/use-person-name';
import { PageSection } from '@/components/app/page-kit/PageKit';
import { PersonName } from '@/components/app/person/PersonName';
import { buildAvatarUrl, deviceWidth } from '@/lib/media-url';
import { formatCount } from '@/lib/format-count';
import { profilePath } from '@/lib/profile-path';
import { cn } from '@/lib/utils';

const SHOWN = 5;

function Row({ row, supply, past }: { row: OwnerRow; supply: number; past?: boolean }) {
  const found = usePersonLookup(row.address, row);
  const src = buildAvatarUrl(row.address, row.avatar ?? found?.avatarImageUrl ?? null, deviceWidth(32));
  return (
    <li>
      <Link
        to={profilePath(row.username || found?.username || row.address)}
        data-owner-row={past ? 'past' : 'now'}
        className="flex min-h-11 items-center gap-3 py-1.5 text-[13px]"
      >
        <span className={cn('flex min-w-0 flex-1 items-center gap-3', past && 'opacity-60')}>
          {src
            ? <img src={src} alt="" loading="lazy" className="h-8 w-8 shrink-0 rounded-lg bg-white/5 object-cover" />
            : <span className="h-8 w-8 shrink-0 rounded-lg bg-white/10" />}
          <span className="min-w-0 truncate font-medium text-white"><PersonName address={row.address} person={row} /></span>
        </span>
        {!past && supply > 1 ? (
          <span className="shrink-0 tabular-nums text-zinc-400">{formatCount(row.balance)} · {row.percent}%</span>
        ) : null}
      </Link>
    </li>
  );
}

function Group({ title, rows, supply, past }: { title: ReactNode; rows: OwnerRow[]; supply: number; past?: boolean }) {
  const { t } = useTranslation();
  const [all, setAll] = useState(false);
  if (!rows.length) return null;
  return (
    <div>
      <h3 className="mb-1 text-[13px] font-semibold text-white">{title}</h3>
      <ul>{(all ? rows : rows.slice(0, SHOWN)).map((r) => <Row key={r.address} row={r} supply={supply} past={past} />)}</ul>
      {!all && rows.length > SHOWN ? (
        <button type="button" onClick={() => setAll(true)} className="min-h-11 text-[13px] font-medium text-zinc-400 [@media(hover:hover)]:hover:text-white">
          {t('nftMarket.showAll', { defaultValue: 'Show all' })}
        </button>
      ) : null}
    </div>
  );
}

export function OwnersSection({ tokenId, readOwner, readKey, page, className }: {
  /** The Riftn post or NFT. */
  tokenId?: string | number | null;
  /** An NFT from another collection: reads its single owner from the chain. */
  readOwner?: () => Promise<string | null>;
  readKey?: string;
  /** On a page: takes the page's own section. */
  page?: boolean;
  className?: string;
}) {
  const { t } = useTranslation();
  const id = tokenId == null ? '' : String(tokenId);
  const history = useQuery({
    queryKey: ['fraction-history', id],
    queryFn: () => getFractionHistory(id),
    enabled: !!id,
    staleTime: 30_000,
    retry: 1,
  });
  const single = useQuery({
    queryKey: ['nft-owner', readKey],
    queryFn: async () => (await readOwner!()) || null,
    enabled: !id && !!readOwner && !!readKey,
    staleTime: 30_000,
    retry: 1,
  });
  const supply = id ? history.data?.supply ?? 1 : 1;
  const rows = id
    ? ownerRows(history.data)
    : single.data
      ? { now: [{ address: single.data, username: null, displayName: null, avatar: null, balance: 1, percent: 100 }], past: [] }
      : null;
  const loading = id ? history.isLoading : single.isLoading;
  const title = t('nftPro.colOwners', { defaultValue: 'Owners' });

  const Wrap = page ? PageSection : 'section';
  if (loading) {
    return (
      <Wrap aria-busy="true" className={className}>
        <h3 className="mb-1 text-[13px] font-semibold text-white">{title}</h3>
        <div className="flex min-h-11 items-center gap-3 py-1.5"><span className="h-8 w-8 rounded-lg theme-skeleton" /><span className="h-3.5 w-28 rounded theme-skeleton" /></div>
      </Wrap>
    );
  }
  if (!rows || (!rows.now.length && !rows.past.length)) return null;
  return (
    <Wrap className={className}>
      <div data-owners className="flex flex-col gap-3">
        <Group title={title} rows={rows.now} supply={supply} />
        <Group title={t('nftMarket.pastOwners', { defaultValue: 'Past owners' })} rows={rows.past} supply={supply} past />
      </div>
    </Wrap>
  );
}
