import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ArrowLeft, Check, ChevronRight, Copy } from 'lucide-react';
import { toast } from 'sonner';
import { askConfirm } from '@/lib/ask';
import { Drawer, DrawerContent, DrawerHeader, DrawerTitle } from '@/components/ui/drawer';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Button } from '@/components/ui/button';
import { AppState } from '@/components/app/AppState';
import { GLASS_STYLES } from '@/constants/app.constants';
import { useListPrintShopProduct, usePrintShops, usePrintShopActions, usePrintShopProducts, useSiteKey } from '@/hooks/use-print-shop';
import { stableListingId } from '@/lib/store-listing-id';
import { groupOf, listingKey, SHOP_GROUPS, SHOP_INFO, shopText } from '@/lib/shop-providers';
import type { PrintShop, PrintShopRow, ShopProvider } from '@/lib/api/dehub/print-shop';

// White on white can't be seen on Minimal Light.
const field = 'bg-white/5 border-white/10 text-white [[data-theme=light]_&]:bg-black/[0.04] [[data-theme=light]_&]:border-black/25';
const link = 'text-sm font-semibold text-white underline underline-offset-4';

/** The seller's listings, to tell what is already in the store and at what price. */
type Listed = { id: string; price: number }[];

/** The button on My store. Hidden until the server knows about print shops. */
export function PrintShopEntry({ storeId, listings }: { storeId: string; listings: Listed }) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const [picked, setPicked] = useState<ShopProvider | null>(null);
  const { data: shops } = usePrintShops();
  if (!shops?.length) return null;
  const shop = shops.length === 1 ? shops[0] : shops.find((s) => s.provider === picked);
  const name = shop && SHOP_INFO[shop.provider].name;
  const any = shops.some((s) => s.connected);
  return (
    <>
      <Button variant="outline" onClick={() => { setPicked(null); setOpen(true); }}>
        {any ? t('printShop.myShops') : t('printShop.connectShop')}
      </Button>
      <Drawer open={open} onOpenChange={setOpen}>
        <DrawerContent column className={GLASS_STYLES.drawer}>
          <DrawerHeader className="flex flex-row items-center gap-2 text-left">
            {shop && shops.length > 1 && (
              <button type="button" onClick={() => setPicked(null)} aria-label={t('common.back')} className="-ml-2.5 h-11 w-11 shrink-0 flex items-center justify-center text-white">
                <ArrowLeft className="h-5 w-5 rtl:rotate-180" />
              </button>
            )}
            <DrawerTitle className="text-white">
              {!shop ? t('printShop.title') : t(shopText(shop.provider, shop.connected ? 'manage' : 'connect'), { shop: name })}
            </DrawerTitle>
          </DrawerHeader>
          {/* A new screen starts at its top. */}
          <div key={`${shop?.provider}-${shop?.connected}`} className="px-4 pb-6 space-y-5 max-h-[75vh] overflow-y-auto">
            {!shop ? (
              <Shops shops={shops} onPick={setPicked} />
            ) : shop.connected ? (
              <>
                {shop.managed ? <p className="text-sm text-zinc-300">{t('printShop.managed')}</p> : <Settings key={shop.provider} shop={shop} />}
                <Products storeId={storeId} provider={shop.provider} listings={listings} />
                {!shop.managed && <Disconnect provider={shop.provider} />}
              </>
            ) : shop.managed ? (
              <p className="text-sm text-zinc-300">{t('printShop.managed')}</p>
            ) : (
              <Connect key={shop.provider} provider={shop.provider} />
            )}
          </div>
        </DrawerContent>
      </Drawer>
    </>
  );
}

function Shops({ shops, onPick }: { shops: PrintShop[]; onPick: (provider: ShopProvider) => void }) {
  const { t } = useTranslation();
  return (
    <div className="space-y-5">
      <p className="text-sm text-zinc-300">{t('printShop.pick')}</p>
      {SHOP_GROUPS.filter((group) => shops.some((s) => groupOf(s.provider) === group)).map((group) => (
        <section key={group}>
          <h3 className="text-xs font-semibold text-zinc-300">{t(`printShop.${group}`)}</h3>
          <ul>
            {shops.filter((s) => groupOf(s.provider) === group).map((s) => (
              <li key={s.provider} className="border-b border-white/10 last:border-0">
                <button type="button" onClick={() => onPick(s.provider)} className="flex w-full min-h-14 items-center gap-3 text-left">
                  <span className="flex-1 min-w-0">
                    <span className="block text-sm font-semibold text-white">{SHOP_INFO[s.provider].built ? t('printShop.siteOwn') : SHOP_INFO[s.provider].name}</span>
                    {s.connected && s.storeName && <span className="block truncate text-xs text-zinc-300">{s.storeName}</span>}
                  </span>
                  {s.connected && <span className="shrink-0 text-xs text-zinc-300">{s.enabled === false ? t('printShop.off') : t('printShop.on')}</span>}
                  <ChevronRight className="h-4 w-4 shrink-0 text-zinc-300 rtl:rotate-180" aria-hidden />
                </button>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}

const moneyKey = (provider: ShopProvider) => (SHOP_INFO[provider].ownStock ? 'printShop.moneyOwn' : 'printShop.money');

function Connect({ provider }: { provider: ShopProvider }) {
  const { t } = useTranslation();
  const { connect } = usePrintShopActions(provider);
  const { name: shop, steps, fields, ownStock, built } = SHOP_INFO[provider];
  const site = useSiteKey(!!built);
  const [typed, setTyped] = useState<Record<string, string>>({});
  const ready = fields.every((f) => typed[f.name]?.trim());
  return (
    <form
      className="space-y-5"
      onSubmit={(e) => {
        e.preventDefault();
        if (!ready || connect.isPending) return;
        connect.mutate(typed, { onSuccess: () => setTyped({}), onError: (err) => toast.error(err.message) });
      }}
    >
      <p className="text-sm text-zinc-300">{ownStock ? t(shopText(provider, 'bodyOwn'), { shop }) : t('printShop.body', { shop })}</p>
      <ol className="space-y-4">
        {steps.map((step, i) => (
          <li key={step.text} className="flex gap-3 text-sm text-white">
            <span className="w-4 shrink-0 font-semibold text-zinc-300 tabular-nums">{i + 1}</span>
            <span className="min-w-0 space-y-1.5">
              <span className="block">{t(`printShop.${step.text}`, { shop })}</span>
              {step.href && <a href={step.href} target="_blank" rel="noopener noreferrer" className={link}>{t('printShop.openPrintful', { shop })}</a>}
              {step.copy && <CopyButton what={step.copy} text={site.data?.[step.copy]} />}
            </span>
          </li>
        ))}
      </ol>
      {fields.map((f) => (
        <div key={f.name}>
          <Label htmlFor={`print-shop-${f.name}`} className="text-zinc-300 text-xs mb-1.5 block">{t(`printShop.${f.label}`, { shop })}</Label>
          <Input
            id={`print-shop-${f.name}`} type={f.secret ? 'password' : 'text'} autoComplete="off" autoCapitalize="none" data-1p-ignore data-lpignore="true"
            spellCheck={false} value={typed[f.name] ?? ''} onChange={(e) => setTyped((was) => ({ ...was, [f.name]: e.target.value }))} className={field}
          />
        </div>
      ))}
      <p className="text-sm text-zinc-300">{t(moneyKey(provider), { shop })}</p>
      {built && <p className="text-sm text-zinc-300">{t('printShop.siteLogins')}</p>}
      {site.isError && (
        <AppState kind="error" size="section" title={site.error.message} primaryAction={{ label: t('common.retry'), onClick: () => void site.refetch(), loading: site.isFetching }} />
      )}
      <Button type="submit" className="w-full" disabled={!ready} loading={connect.isPending}>{t(shopText(provider, 'submit'), { shop })}</Button>
    </form>
  );
}

function CopyButton({ what, text }: { what: 'guide' | 'key'; text?: string }) {
  const { t } = useTranslation();
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text!);
      toast.success(what === 'key' ? t('printShop.siteKeyCopied') : t('printShop.siteGuideCopied'));
    } catch {
      toast.error(t('printShop.siteCopyFailed'));
    }
  };
  return (
    <Button type="button" variant="secondary" disabled={!text} onClick={() => void copy()}>
      <Copy aria-hidden />
      {what === 'key' ? t('printShop.siteCopyKey') : t('printShop.siteCopyGuide')}
    </Button>
  );
}

/** What the site had to prove before it was connected. */
function SiteChecks() {
  const { t } = useTranslation();
  const { data, hasNextPage } = usePrintShopProducts('website');
  const found = data?.pages.reduce((n, page) => n + page.products.length, 0);
  return (
    <ul className="space-y-2 text-sm text-white">
      {[t('printShop.siteYours'), t('printShop.siteFound', { n: found === undefined ? '…' : `${found}${hasNextPage ? '+' : ''}` }), t('printShop.siteTested')].map((line) => (
        <li key={line} className="flex items-center gap-2.5"><Check className="h-4 w-4 shrink-0" aria-hidden />{line}</li>
      ))}
    </ul>
  );
}

function Settings({ shop }: { shop: PrintShop }) {
  const { t } = useTranslation();
  const { update } = usePrintShopActions(shop.provider);
  const { name, ownStock, built } = SHOP_INFO[shop.provider];
  const [daily, setDaily] = useState(String(shop.dailyLimitUsd ?? ''));
  const [weekly, setWeekly] = useState(String(shop.perPersonWeekly ?? ''));
  const changed = daily !== String(shop.dailyLimitUsd) || weekly !== String(shop.perPersonWeekly);
  const onError = (err: Error) => toast.error(err.message);
  return (
    <section className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="text-sm font-semibold text-white [overflow-wrap:anywhere]">{t('printShop.connected', { name: shop.storeName })}</p>
          <p className="text-xs text-zinc-300">{t(shopText(shop.provider, 'tokenEnding'), { hint: shop.keyHint })}</p>
        </div>
        <label className="flex items-center gap-2 text-sm text-white shrink-0">
          {t('printShop.takingOrders')}
          <Switch checked={!!shop.enabled} disabled={update.isPending} onCheckedChange={(enabled) => update.mutate({ enabled }, { onError })} />
        </label>
      </div>
      {built && <SiteChecks />}
      <p className="text-sm text-zinc-300">{t(moneyKey(shop.provider), { shop: name })}</p>
      <div className="grid grid-cols-2 gap-3 items-end">
        <div>
          <Label htmlFor="print-shop-daily" className="text-zinc-300 text-xs mb-1.5 block">{ownStock ? t('printShop.dailyOwn') : t('printShop.dailyLimit', { shop: name })}</Label>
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

function Products({ storeId, provider, listings }: { storeId: string; provider: ShopProvider; listings: Listed }) {
  const { t } = useTranslation();
  const { name: shop, products: href } = SHOP_INFO[provider];
  const { data, isPending, isError, error, refetch, isFetching, hasNextPage, fetchNextPage, isFetchingNextPage } = usePrintShopProducts(provider);
  const rows = useMemo(() => data?.pages.flatMap((page) => page.products) ?? [], [data]);
  return (
    <section className="space-y-3">
      <h3 className="text-sm font-semibold text-white">{t(shopText(provider, 'products'), { shop })}</h3>
      {isPending ? (
        <ul className="space-y-3" aria-hidden>
          {[0, 1, 2].map((i) => <li key={i} className="h-14 rounded-lg bg-white/5 animate-pulse" />)}
        </ul>
      ) : isError ? (
        <AppState kind="error" size="section" title={error.message} primaryAction={{ label: t('common.retry'), onClick: () => void refetch(), loading: isFetching }} />
      ) : rows.length === 0 ? (
        <div className="space-y-2">
          <p className="text-sm text-zinc-300">{t(shopText(provider, 'empty'), { shop })}</p>
          {href && <a href={href} target="_blank" rel="noopener noreferrer" className={link}>{t('printShop.openPrintful', { shop })}</a>}
        </div>
      ) : (
        <ul className="space-y-3">
          {rows.map((row) => <ProductRow key={row.id} row={row} storeId={storeId} provider={provider} listings={listings} />)}
        </ul>
      )}
      {hasNextPage && (
        <Button variant="secondary" className="w-full" loading={isFetchingNextPage} onClick={() => void fetchNextPage()}>{t('printShop.more')}</Button>
      )}
    </section>
  );
}

function ProductRow({ row, storeId, provider, listings }: { row: PrintShopRow; storeId: string; provider: ShopProvider; listings: Listed }) {
  const { t } = useTranslation();
  const add = useListPrintShopProduct(storeId, provider);
  const [listingId, setListingId] = useState('');
  /** Set once the shop turned out to have no price. */
  const [price, setPrice] = useState<string | null>(null);
  useEffect(() => {
    let live = true;
    void stableListingId(storeId, listingKey(provider, row.id)).then((id) => { if (live) setListingId(id); });
    return () => { live = false; };
  }, [storeId, provider, row.id]);
  const mine = listings.find((l) => l.id === listingId);
  const listed = !!mine;
  const submit = () => add.mutate({ productId: row.id, listed, price: Number(price) || undefined }, {
    onSuccess: ({ ask }) => {
      if (ask !== undefined) return setPrice(String(mine?.price ?? ask ?? ''));
      setPrice(null);
      toast.success(listed ? t(shopText(provider, 'updated'), { shop: SHOP_INFO[provider].name }) : t('printShop.added'));
    },
    onError: (err) => toast.error(err.message),
  });
  return (
    <li className="space-y-2">
      <div className="flex items-center gap-3">
        <div className="w-14 h-14 rounded-lg overflow-hidden bg-white/10 shrink-0">
          {row.image && <img src={row.image} alt="" loading="lazy" className="w-full h-full object-cover" />}
        </div>
        <div className="flex-1 min-w-0">
          <p className="text-sm font-medium text-white truncate">{row.title}</p>
          <p className="text-xs text-zinc-300">{t('printShop.options', { n: row.options })}</p>
        </div>
        <Button
          variant={listed ? 'secondary' : 'default'} disabled={!listingId || (price !== null && !(Number(price) > 0))} loading={add.isPending}
          onClick={submit}
        >
          {listed ? t('printShop.update') : t('printShop.add')}
        </Button>
      </div>
      {price !== null && (
        <div>
          <Label htmlFor={`print-shop-price-${row.id}`} className="text-zinc-300 text-xs mb-1.5 block">{t('printShop.price')}</Label>
          <Input
            id={`print-shop-price-${row.id}`} inputMode="decimal" autoFocus value={price} className={field}
            onChange={(e) => setPrice(e.target.value.replace(',', '.').replace(/[^\d.]/g, ''))}
          />
        </div>
      )}
    </li>
  );
}

function Disconnect({ provider }: { provider: ShopProvider }) {
  const { t } = useTranslation();
  const { disconnect } = usePrintShopActions(provider);
  const { name: shop } = SHOP_INFO[provider];
  return (
    <Button
      variant="secondary" className="w-full" loading={disconnect.isPending}
      onClick={async () => {
        if (!(await askConfirm(t(shopText(provider, 'disconnectAsk'), { shop }), { action: t('printShop.disconnect'), danger: true }))) return;
        disconnect.mutate(undefined, {
          onSuccess: () => toast.success(t(shopText(provider, 'disconnected'), { shop })),
          onError: (err) => toast.error(err.message),
        });
      }}
    >
      {t('printShop.disconnect')}
    </Button>
  );
}
