import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { usePublicShops } from '@/hooks/use-stores';
import { shopInitials, type ShopSummary } from '@/lib/store-front';

function ShopLink({ shop }: { shop: ShopSummary }) {
  const [failed, setFailed] = useState<string>();
  const avatar = shop.avatar_url;
  return (
    <Link to={`/stores/${encodeURIComponent(shop.id)}`} aria-label={shop.name}
      className="flex w-20 shrink-0 flex-col items-center gap-2 rounded-xl focus-visible:outline focus-visible:outline-2">
      <span aria-hidden="true" className="flex size-16 items-center justify-center overflow-hidden rounded-full border border-current/15 bg-current/5 font-semibold">
        {avatar && avatar !== failed
          ? <img src={avatar} alt="" loading="lazy" className="size-full object-cover" onError={() => setFailed(avatar)} />
          : shopInitials(shop.name)}
      </span>
      <span className="w-full truncate text-center text-xs font-medium">{shop.name}</span>
    </Link>
  );
}

export function ShopLinks() {
  const { t } = useTranslation();
  const { data, isError, hasNextPage, isFetching, fetchNextPage, refetch } = usePublicShops();
  const shops = data?.pages.flatMap(page => page.shops) ?? [];
  if (!isError && !shops.length && !hasNextPage) return null;
  return (
    <nav aria-label={t('stores.title')} className="flex items-center gap-3 overflow-x-auto p-1">
      {!isError && shops.map(shop => <ShopLink key={shop.id} shop={shop} />)}
      {(isError || hasNextPage) && (
        <button type="button" disabled={isFetching} className="min-h-11 shrink-0 px-3 text-sm underline"
          onClick={() => isError ? refetch() : fetchNextPage()}>
          {isError ? t('common.retry') : t('common.loadMore', { defaultValue: 'Load more' })}
        </button>
      )}
    </nav>
  );
}
