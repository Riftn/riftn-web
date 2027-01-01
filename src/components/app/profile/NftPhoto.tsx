import React, { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useCollectedNfts } from '@/hooks/use-collected-nfts';
import { type CollectedNft, isSpamNft } from '@/lib/market/collected';
import { prepareProfileImage } from '@/lib/profile-image-edit';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';

const label = (n: CollectedNft) => [n.collectionName, n.name, '#' + n.tokenId].filter(Boolean).join(' ');
const key = (n: CollectedNft) => [n.chainId, n.contract, n.tokenId].join(':');

// Pass the selected asset alongside the image only after confirmation.
export function NftPhoto({ address, onSave }: { address: string; onSave: (photo: File, asset: CollectedNft) => void }) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState('');
  const [selected, select] = useState<CollectedNft>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  const request = useRef(0);
  useEffect(() => () => { request.current++; }, [address]);
  const q = useCollectedNfts(address, open);
  const items = q.hidden ? [] : q.items.filter(n => !isSpamNft(n) && Number(n.balance) > 0 &&
    /^https:\/\//i.test(n.image ?? '') && label(n).toLowerCase().includes(search.trim().toLowerCase()));
  const cancel = () => {
    request.current++;
    setBusy(false);
    setError(false);
    setOpen(false);
    setSearch('');
    select(undefined);
  };
  const save = async () => {
    if (!selected?.image || busy || !items.some(n => key(n) === key(selected))) return;
    const id = ++request.current;
    setBusy(true);
    setError(false);
    try {
      const { heldAmount } = await import('../nft-market/NftSheet');
      const { held } = await heldAmount(selected, address.toLowerCase());
      if (held <= 0n) throw new Error();
      if (id !== request.current) return;
      const response = await fetch(selected.image, { credentials: 'omit', referrerPolicy: 'no-referrer' });
      if (!response.ok) throw new Error();
      const blob = await response.blob();
      if (!/^image\/(png|jpeg|gif|webp)$/i.test(blob.type) || blob.size > 5 * 1024 * 1024) throw new Error();
      const photo = await prepareProfileImage(new File([blob], 'avatar.' + blob.type.split('/')[1], { type: blob.type }), 'avatar');
      if (id !== request.current) return;
      onSave(photo, selected);
      cancel();
    } catch {
      if (id === request.current) { setError(true); setBusy(false); }
    }
  };
  const title = t('profileImage.nftPhoto', 'Use NFT as profile picture');
  const message = error || q.isError ? t('settings.avatarUpdateFailed') : q.isFetching ? t('common.loading', 'Loading…') :
    !items.length ? t('profileImage.noArtwork', 'No matching artwork') : '';
  if (!open) return <Button type="button" variant="ghost" onClick={() => setOpen(true)}>{title}</Button>;
  return <section className="space-y-3">
    {selected ? <img src={selected.image!} referrerPolicy="no-referrer" alt={label(selected)} className="mx-auto size-28 rounded-full object-cover" /> : <>
      <Input value={search} onChange={e => setSearch(e.target.value)} aria-label={title} placeholder={t('common.search', 'Search')} />
      <div className="grid grid-cols-3 gap-2 max-h-64 overflow-auto">
        {items.map(n => <button key={key(n)} type="button" onClick={() => select(n)} className="truncate text-xs">
          <img loading="lazy" referrerPolicy="no-referrer" src={n.image!} alt="" className="aspect-square w-full object-cover rounded-lg" />{label(n)}
        </button>)}
      </div>
      {q.hasNextPage && <Button type="button" disabled={q.isFetching} onClick={() => void q.fetchNextPage()}>{t('common.loadMore', 'Load more')}</Button>}
    </>}
    {message && <p role="status">{message}</p>}
    <div className="flex flex-wrap gap-2">
      <Button type="button" variant="outline" onClick={cancel}>{t('common.cancel')}</Button>
      {selected && <Button type="button" disabled={busy} onClick={save}>{t('common.save')}</Button>}
    </div>
  </section>;
}
