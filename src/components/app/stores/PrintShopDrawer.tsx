import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { Drawer, DrawerContent, DrawerHeader, DrawerTitle } from '@/components/ui/drawer';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Button } from '@/components/ui/button';
import { AppState } from '@/components/app/AppState';
import { GLASS_STYLES } from '@/constants/app.constants';
import { useListPrintShopProduct, usePrintShop, usePrintShopActions, usePrintShopProducts } from '@/hooks/use-print-shop';
import { stableListingId } from '@/lib/store-listing-id';
import type { PrintShop, PrintShopRow } from '@/lib/api/dehub/print-shop';

const PRINTFUL_STORES = 'https://www.printful.com/dashboard/store';
const PRINTFUL_TOKENS = 'https://developers.printful.com/tokens';

const field = 'bg-white/5 border-white/10 text-white';
const link = 'text-sm font-semibold text-white underline underline-offset-4';

/** The button on My store. Hidden until the server knows about print shops. */
export function PrintShopEntry({ storeId, listingIds }: { storeId: string; listingIds: string[] }) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const { data: shop } = usePrintShop();
  if (!shop) return null;
  return (
    <>
      <Button variant="outline" onClick={() => setOpen(true)}>
        {shop.connected ? t('printShop.manage') : t('printShop.connect')}
      </Button>
      <Drawer open={open} onOpenChange={setOpen}>
        <DrawerContent column className={GLASS_STYLES.drawer}>
          <DrawerHeader>
            <DrawerTitle className="text-white">{shop.connected ? t('printShop.manage') : t('printShop.title')}</DrawerTitle>
          </DrawerHeader>
          <div className="px-4 pb-6 space-y-5 max-h-[75vh] overflow-y-auto">
            {shop.connected ? (
              <>
                {shop.managed ? <p className="text-sm text-zinc-300">{t('printShop.managed')}</p> : <Settings shop={shop} />}
                <Products storeId={storeId} listingIds={listingIds} />
                {!shop.managed && <Disconnect />}
              </>
            ) : shop.managed ? (
              <p className="text-sm text-zinc-300">{t('printShop.managed')}</p>
            ) : (
              <Connect />
            )}
          </div>
        </DrawerContent>
      </Drawer>
    </>
  );
}

function Connect() {
  const { t } = useTranslation();
  const { connect } = usePrintShopActions();
  const [key, setKey] = useState('');
  const steps = [
    { text: t('printShop.step1'), href: PRINTFUL_STORES, label: t('printShop.openPrintful') },
    { text: t('printShop.step2') },
    { text: t('printShop.step3'), href: PRINTFUL_TOKENS, label: t('printShop.openTokens') },
  ];
  return (
    <form
      className="space-y-5"
      onSubmit={(e) => {
        e.preventDefault();
        if (!key.trim() || connect.isPending) return;
        connect.mutate(key.trim(), { onSuccess: () => setKey(''), onError: (err) => toast.error(err.message) });
      }}
    >
      <p className="text-sm text-zinc-300">{t('printShop.body')}</p>
      <ol className="space-y-4">
        {steps.map((step, i) => (
          <li key={step.text} className="flex gap-3 text-sm text-white">
            <span className="w-4 shrink-0 font-semibold text-zinc-300 tabular-nums">{i + 1}</span>
            <span className="min-w-0 space-y-1.5">
              <span className="block">{step.text}</span>
              {step.href && <a href={step.href} target="_blank" rel="noopener noreferrer" className={link}>{step.label}</a>}
            </span>
          </li>
        ))}
      </ol>
      <div>
        <Label htmlFor="print-shop-key" className="text-zinc-300 text-xs mb-1.5 block">{t('printShop.token')}</Label>
        <Input
          id="print-shop-key" type="password" autoComplete="off" data-1p-ignore data-lpignore="true" spellCheck={false}
          value={key} onChange={(e) => setKey(e.target.value)} className={field}
        />
      </div>
      <p className="text-sm text-zinc-300">{t('printShop.money')}</p>
      <Button type="submit" className="w-full" disabled={!key.trim()} loading={connect.isPending}>{t('printShop.connect')}</Button>
    </form>
  );
}

function Settings({ shop }: { shop: PrintShop }) {
  const { t } = useTranslation();
  const { update } = usePrintShopActions();
  const [daily, setDaily] = useState(String(shop.dailyLimitUsd ?? ''));
  const [weekly, setWeekly] = useState(String(shop.perPersonWeekly ?? ''));
  const changed = daily !== String(shop.dailyLimitUsd) || weekly !== String(shop.perPersonWeekly);
  const onError = (err: Error) => toast.error(err.message);
  return (
    <section className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="text-sm font-semibold text-white truncate">{t('printShop.connected', { name: shop.storeName })}</p>
          <p className="text-xs text-zinc-300">{t('printShop.tokenEnding', { hint: shop.keyHint })}</p>
        </div>
        <label className="flex items-center gap-2 text-sm text-white shrink-0">
          {t('printShop.takingOrders')}
          <Switch checked={!!shop.enabled} disabled={update.isPending} onCheckedChange={(enabled) => update.mutate({ enabled }, { onError })} />
        </label>
      </div>
      <p className="text-sm text-zinc-300">{t('printShop.money')}</p>
      <div className="grid grid-cols-2 gap-3 items-end">
        <div>
          <Label htmlFor="print-shop-daily" className="text-zinc-300 text-xs mb-1.5 block">{t('printShop.dailyLimit')}</Label>
          <Input id="print-shop-daily" inputMode="numeric" value={daily} onChange={(e) => setDaily(e.target.value.replace(/\D/g, ''))} className={field} />
        </div>
        <div>
          <Label htmlFor="print-shop-weekly" className="text-zinc-300 text-xs mb-1.5 block">{t('printShop.weeklyLimit')}</Label>
          <Input id="print-shop-weekly" inputMode="numeric" value={weekly} onChange={(e) => setWeekly(e.target.value.replace(/\D/g, ''))} className={field} />
        </div>
      </div>
      <div className="flex items-center justify-between gap-3 min-h-10">
        <p className="text-xs text-zinc-300">
          {t('printShop.spent', { used: `$${(shop.spentTodayUsd ?? 0).toFixed(2)}`, limit: `$${shop.dailyLimitUsd}` })}
        </p>
        {changed && (
          <Button
            variant="secondary" disabled={!daily || !weekly} loading={update.isPending}
            onClick={() => update.mutate(
              { dailyLimitUsd: Number(daily), perPersonWeekly: Number(weekly) },
              { onSuccess: () => toast.success(t('printShop.saved')), onError },
            )}
          >
            {t('printShop.save')}
          </Button>
        )}
      </div>
    </section>
  );
}

function Products({ storeId, listingIds }: { storeId: string; listingIds: string[] }) {
  const { t } = useTranslation();
  const { data, isPending, isError, error, refetch, isFetching, hasNextPage, fetchNextPage, isFetchingNextPage } = usePrintShopProducts(true);
  const rows = useMemo(() => data?.pages.flatMap((page) => page.products) ?? [], [data]);
  return (
    <section className="space-y-3">
      <h3 className="text-sm font-semibold text-white">{t('printShop.products')}</h3>
      {isPending ? (
        <ul className="space-y-3" aria-hidden>
          {[0, 1, 2].map((i) => <li key={i} className="h-14 rounded-lg bg-white/5 animate-pulse" />)}
        </ul>
      ) : isError ? (
        <AppState kind="error" size="section" title={error.message} primaryAction={{ label: t('common.retry'), onClick: () => void refetch(), loading: isFetching }} />
      ) : rows.length === 0 ? (
        <div className="space-y-2">
          <p className="text-sm text-zinc-300">{t('printShop.empty')}</p>
          <a href={PRINTFUL_STORES} target="_blank" rel="noopener noreferrer" className={link}>{t('printShop.openPrintful')}</a>
        </div>
      ) : (
        <ul className="space-y-3">
          {rows.map((row) => <ProductRow key={row.id} row={row} storeId={storeId} listingIds={listingIds} />)}
        </ul>
      )}
      {hasNextPage && (
        <Button variant="secondary" className="w-full" loading={isFetchingNextPage} onClick={() => void fetchNextPage()}>{t('printShop.more')}</Button>
      )}
    </section>
  );
}

function ProductRow({ row, storeId, listingIds }: { row: PrintShopRow; storeId: string; listingIds: string[] }) {
  const { t } = useTranslation();
  const add = useListPrintShopProduct(storeId);
  const [listingId, setListingId] = useState('');
  useEffect(() => {
    let live = true;
    void stableListingId(storeId, `print-shop:${row.id}`).then((id) => { if (live) setListingId(id); });
    return () => { live = false; };
  }, [storeId, row.id]);
  const listed = listingIds.includes(listingId);
  return (
    <li className="flex items-center gap-3">
      <div className="w-14 h-14 rounded-lg overflow-hidden bg-white/10 shrink-0">
        {row.image && <img src={row.image} alt="" loading="lazy" className="w-full h-full object-cover" />}
      </div>
      <div className="flex-1 min-w-0">
        <p className="text-sm font-medium text-white truncate">{row.title}</p>
        <p className="text-xs text-zinc-300">{t('printShop.options', { n: row.options })}</p>
      </div>
      <Button
        variant={listed ? 'secondary' : 'default'} disabled={!listingId} loading={add.isPending}
        onClick={() => add.mutate({ productId: row.id, listed }, {
          onSuccess: () => toast.success(listed ? t('printShop.updated') : t('printShop.added')),
          onError: (err) => toast.error(err.message),
        })}
      >
        {listed ? t('printShop.update') : t('printShop.add')}
      </Button>
    </li>
  );
}

function Disconnect() {
  const { t } = useTranslation();
  const { disconnect } = usePrintShopActions();
  return (
    <Button
      variant="secondary" className="w-full" loading={disconnect.isPending}
      onClick={() => {
        if (!window.confirm(t('printShop.disconnectAsk'))) return;
        disconnect.mutate(undefined, {
          onSuccess: () => toast.success(t('printShop.disconnected')),
          onError: (err) => toast.error(err.message),
        });
      }}
    >
      {t('printShop.disconnect')}
    </Button>
  );
}
