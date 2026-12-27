import { StoreImport } from "./StoreImport";
import { PrintShopEntry } from "./PrintShopDrawer";
import { useTranslation as _useCopy } from 'react-i18next';
import { askConfirm } from '@/lib/ask';
import { EntityCover } from '@/components/app/covers/EntityCover';
import { tokenLabel } from '@/lib/token-label';
/**
 * My Store Tab
 * =============
 * Seller dashboard: manage listings and view orders across multiple stores.
 */

import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { DhbCoin } from '@/components/app/DhbAmount';
import { Package, ShoppingBag, MoreVertical, Archive, CheckCircle } from "lucide-react";
import Trash from "@/components/ui/cut-icons/delete";
import Pencil from "@/components/ui/cut-icons/edit";
import StoreIcon from "@/components/ui/cut-icons/store";

import Settings from "@/components/ui/cut-icons/settings";
import Share2 from "@/components/ui/cut-icons/feedshare";
import { ShareEntityDrawer } from '@/components/app/ShareEntityDrawer';
import { dehubLinkFor } from '@/lib/dehub-links';

import { Button } from '@/components/ui/button';
import { useAuth } from '@/contexts/AuthContext';
import { useTokenPrices } from '@/hooks/use-token-prices';
import dehubCoin from '@/assets/dehub-coin.png';
import { useMyStores, useMyListings, useMyOrders, useUpdateListing, useUpdateOrderStatus } from '@/hooks/use-stores';
import { SetupStoreFlow } from './SetupStoreFlow';
import { CreateListingDrawer } from './CreateListingDrawer';
import { EditListingDrawer } from './EditListingDrawer';
import { EditStoreDrawer } from './EditStoreDrawer';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { ShowEmpty } from '@/components/app/page-kit/Showroom';
import { PageSection, PageTabs, type PageTab } from '@/components/app/page-kit/PageKit';
import { toast } from 'sonner';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { LiquidGlassBubble } from '@/components/ui/liquid-glass-bubble';
import { AppState } from '@/components/app/AppState';
import { PageRowsLoading } from '@/components/app/page-kit/PageRowsLoading';
import { LoadFailed } from '@/components/app/LoadFailed';
import { fitImage, isMdUp } from '@/lib/media-url';

type StoreSubTab = 'listings' | 'orders' | 'purchases';

interface MyStoreTabProps {
  createListingOpen?: boolean;
  onCreateListingClose?: () => void;
  createStoreOpen?: boolean;
  onCreateStoreClose?: () => void;
}

export function MyStoreTab({ createListingOpen = false, onCreateListingClose, createStoreOpen = false, onCreateStoreClose }: MyStoreTabProps) {
  const { t: _copy } = _useCopy();
  const { t } = useTranslation();
  const { isAuthenticated, openLoginModal } = useAuth();
  const { data: stores = [], isLoading: loadingStores, isError: storesFailed, isFetching: storesFetching, refetch: refetchStores } = useMyStores();
  const { data: listings = [] } = useMyListings();
  const { data: sellerOrders = [], isLoading: salesLoading, isError: salesFailed, refetch: refetchSales } = useMyOrders('seller');
  const { data: buyerOrders = [], isLoading: purchasesLoading, isError: purchasesFailed, refetch: refetchPurchases } = useMyOrders('buyer');
  const updateListing = useUpdateListing();
  const updateOrderStatus = useUpdateOrderStatus();
  const { data: prices } = useTokenPrices();
  const [selectedStoreId, setSelectedStoreId] = useState<string | null>(null);
  const [editListing, setEditListing] = useState<any>(null);
  const [editStore, setEditStore] = useState<any>(null);
  const [subTab, setSubTab] = useState<StoreSubTab>('listings');
  const [showSetupFlow, setShowSetupFlow] = useState(false);
  // One share drawer for the store link and every product link.
  const [shareTarget, setShareTarget] = useState<{ url: string; title: string } | null>(null);

  // Resolve active store
  const activeStore = stores.find(s => s.id === selectedStoreId) || stores[0] || null;
  const activeStoreId = activeStore?.id;

  // Filter listings for the active store
  const storeListings = activeStoreId ? listings.filter((l: any) => l.store_id === activeStoreId) : listings;

  if (!isAuthenticated) {
    return (
      <div className="text-center py-16">
        <p className="text-zinc-400 text-sm mb-4">{t('stores.signInToManage')}</p>
        <Button onClick={() => openLoginModal()}>{t('stores.signIn')}</Button>
      </div>
    );
  }

  if (loadingStores) {
    return <PageRowsLoading rows={5} label={t('stores.loading')} className="py-4" />;
  }

  // A failed read with nothing cached must not look like "no store yet": that
  // walks an existing seller into setting up a duplicate. Gated on the empty
  // list so a failed background refresh keeps a working dashboard.
  if (storesFailed && stores.length === 0 && !createStoreOpen && !showSetupFlow) {
    return (
      <AppState
        kind="error"
        title={t('common.failedToLoad')}
        primaryAction={{ label: t('common.retry'), onClick: () => void refetchStores(), loading: storesFetching }}
      />
    );
  }

  // Show setup flow if no stores or explicitly requested
  if (stores.length === 0 || createStoreOpen || showSetupFlow) {
    return (
      <SetupStoreFlow
        onComplete={(id) => { setSelectedStoreId(id); setSubTab("listings"); setShowSetupFlow(false); onCreateStoreClose?.(); }}
        onCancel={stores.length > 0 ? () => { setShowSetupFlow(false); onCreateStoreClose?.(); } : undefined}
      />
    );
  }

  const handleArchive = (id: string) => {
    updateListing.mutate({ id, status: 'archived' }, { onSuccess: () => toast.success(t('stores.listingArchived')) });
  };

  const handleMarkSold = (id: string) => {
    updateListing.mutate({ id, status: 'sold' }, { onSuccess: () => toast.success(t('stores.markedAsSold')) });
  };

  const tabs: PageTab<StoreSubTab>[] = [
    { id: 'listings', label: t('stores.tabMyListings'), count: storeListings.length },
    { id: 'orders', label: t('stores.tabOrders'), count: sellerOrders.length },
    { id: 'purchases', label: t('stores.tabPurchases'), count: buyerOrders.length },
  ];

  return (
    <div className="flex flex-col gap-3">
      <PageTabs variant="underline" size="sm" value={subTab} onChange={setSubTab} tabs={tabs} />
      {/* Store header with avatar + info + edit */}
      <div data-keep-dark className="relative rounded-xl overflow-hidden border border-white/[0.12] bg-zinc-950">
        {/* Full banner background */}
        <div className="absolute inset-0">
          {activeStore?.banner_url ? (
            <img src={fitImage(activeStore.banner_url, isMdUp() ? 640 : 390)} className="w-full h-full object-cover" alt="" />
          ) : (
            <EntityCover kind="store" source={{ id: activeStore?.id, title: activeStore?.name }} variant="scene" />
          )}
          <div className={`absolute inset-0 ${activeStore?.banner_url ? 'bg-black/65' : 'bg-black/30'}`} />
        </div>

        {/* Content on top */}
        <div className="relative z-10 p-4 flex items-center gap-3">
          {activeStore?.avatar_url ? (
            <img src={fitImage(activeStore.avatar_url, 56)} className="w-14 h-14 rounded-lg object-cover border-2 border-white/10 shrink-0" alt="" />
          ) : (
            <div className="w-14 h-14 rounded-lg bg-black/40 border-2 border-white/10 flex items-center justify-center text-lg font-bold text-white shrink-0">
              {(activeStore?.name || 'S')[0].toUpperCase()}
            </div>
          )}
          <div className="flex-1 min-w-0">
            {stores.length > 1 ? (
              <Select value={activeStoreId || ''} onValueChange={setSelectedStoreId}>
                <SelectTrigger className="bg-white/5 border-white/10 text-white w-full h-8 text-sm">
                  <SelectValue placeholder={t('stores.selectStore')} />
                </SelectTrigger>
                <SelectContent className="bg-zinc-900 border-white/10">
                  {stores.map((s: any) => (
                    <SelectItem key={s.id} value={s.id}>{s.name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            ) : (
              <h2 className="text-sm font-semibold text-white truncate">{activeStore?.name}</h2>
            )}
            <p className="mt-0.5 flex flex-wrap items-center gap-x-2 text-[12px] text-zinc-300">
              <span>{t('stores.listingCount', { count: storeListings.length })}</span>
              <span>·</span>
              <span>{sellerOrders.reduce((sum: number, o: any) => sum + Number(o.amount || 0), 0).toLocaleString()} <DhbCoin /> {t('stores.earned')}</span>
              <span>·</span>
              <span>{t('stores.since', { date: activeStore?.created_at ? new Date(activeStore.created_at).toLocaleDateString(undefined, { month: 'short', year: 'numeric' }) : '—' })}</span>
            </p>
          </div>
          {activeStore && (
            <button
              type="button"
              onClick={() => setShareTarget({ url: dehubLinkFor.store(activeStore.id), title: activeStore.name || t('stores.store') })}
              aria-label={t('stores.shareStore')}
              title={t('stores.shareStore')}
              className="shrink-0 w-8 h-8 rounded-xl bg-white/10 [@media(hover:hover)]:hover:bg-white/20 flex items-center justify-center transition-colors"
            >
              <Share2 className="w-4 h-4 text-white" />
            </button>
          )}
          <button
            onClick={() => setEditStore(activeStore)}
            aria-label={t('stores.editStore', { defaultValue: 'Edit store' })}
            className="shrink-0 w-8 h-8 rounded-xl bg-white/10 hover:bg-white/20 flex items-center justify-center transition-colors"
          >
            <Settings className="w-4 h-4 text-white" />
          </button>
        </div>
      </div>

      {/* Content */}
      {subTab === "listings" && activeStore && (
        <div className="flex flex-wrap items-start gap-x-4 gap-y-2">
          <PrintShopEntry key={`print-${activeStore.id}`} storeId={activeStore.id} listings={storeListings} />
          <StoreImport key={activeStore.id} store={activeStore} listings={storeListings} />
        </div>
      )}
      {subTab === 'listings' && (
        storeListings.length === 0 ? (
          <ShowEmpty small object="gift" title={_copy("copy.38975ad4e835", { defaultValue: "No listings yet" })} body={_copy("copy.791685ccbc92", { defaultValue: "Create your first listing to start selling." })} />
        ) : (
          <PageSection flush>
            {storeListings.map((l: any) => (
              <div key={l.id} className="flex items-center gap-3 border-b border-white/10 px-3 py-2.5 last:border-b-0">
                <div className="w-12 h-12 rounded-lg bg-white/10 overflow-hidden shrink-0">
                  {(l.images as string[])?.[0] && <img src={(l.images as string[])[0]} className="w-full h-full object-cover" alt="" />}
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium truncate text-white">{l.title}</p>
                  <p className="text-xs text-zinc-400 flex items-center gap-1">
                    {(() => {
                      const usd = Number(l.price);
                      const dhb = prices?.DHB && prices.DHB > 0 ? Math.ceil(usd / prices.DHB) : null;
                      return dhb ? (<><img src={dehubCoin} alt={tokenLabel()} className="w-3.5 h-3.5 inline" />{dhb.toLocaleString()} · ${usd.toFixed(2)}</>) : `$${usd.toFixed(2)}`;
                    })()}
                     · <span className="capitalize">{l.status}</span>
                  </p>
                </div>
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button variant="ghost" size="icon" className="h-8 w-8"><MoreVertical className="w-4 h-4" /></Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent>
                    <DropdownMenuItem onClick={() => setEditListing(l)}>
                      <Pencil className="w-4 h-4 mr-2" /> {t('stores.edit')}
                    </DropdownMenuItem>
                    {l.status === 'active' && (
                      <DropdownMenuItem onClick={() => setShareTarget({ url: dehubLinkFor.listing(l.store_id, l.id), title: l.title })}>
                        <Share2 className="w-4 h-4 mr-2" /> {t('stores.shareItem')}
                      </DropdownMenuItem>
                    )}
                    <DropdownMenuItem onClick={() => handleMarkSold(l.id)}>
                      <CheckCircle className="w-4 h-4 mr-2" /> {t('stores.markSold')}
                    </DropdownMenuItem>
                    <DropdownMenuItem onClick={() => handleArchive(l.id)}>
                      <Archive className="w-4 h-4 mr-2" /> {t('stores.archive')}
                    </DropdownMenuItem>
                    <DropdownMenuItem disabled={updateListing.isPending} onClick={async () => {
                      if (!(await askConfirm(t('stores.confirmRemoveListing', { defaultValue: 'Remove “{{title}}” from your store?', title: l.title }), { action: t('common.remove'), danger: true }))) return;
                      updateListing.mutate({ id: l.id, status: 'deleted' }, {
                        onSuccess: () => toast.success(t('stores.listingRemoved', { defaultValue: 'Listing removed.' })),
                        onError: () => toast.error(t('common.tryAgain')),
                      });
                    }}>
                      <Trash className="w-4 h-4 mr-2" /> {t('common.delete')}
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              </div>
            ))}
          </PageSection>
        )
      )}

      {subTab === 'orders' && (
        salesFailed && !sellerOrders.length ? (
          <LoadFailed onRetry={refetchSales} />
        ) : salesLoading ? (
          <PageRowsLoading rows={3} />
        ) : sellerOrders.length === 0 ? (
          <ShowEmpty small object="coin-bag" title={t('stores.noOrders')} />
        ) : (
          <PageSection flush>
            {sellerOrders.map((o: any) => (
              <OrderRow key={o.id} order={o} type="seller" onUpdateStatus={(id, status) => updateOrderStatus.mutate({ id, status })} />
            ))}
          </PageSection>
        )
      )}

      {subTab === 'purchases' && (
        purchasesFailed && !buyerOrders.length ? (
          <LoadFailed onRetry={refetchPurchases} />
        ) : purchasesLoading ? (
          <PageRowsLoading rows={3} />
        ) : buyerOrders.length === 0 ? (
          <ShowEmpty small object="card" title={t('stores.noPurchases')} />
        ) : (
          <PageSection flush>
            {buyerOrders.map((o: any) => (
              <OrderRow key={o.id} order={o} type="buyer" onUpdateStatus={(id, status) => updateOrderStatus.mutate({ id, status })} />
            ))}
          </PageSection>
        )
      )}

      {activeStoreId && (
        <>
          <CreateListingDrawer open={createListingOpen} onClose={() => onCreateListingClose?.()} storeId={activeStoreId} />
          <EditListingDrawer open={!!editListing} onClose={() => setEditListing(null)} listing={editListing} />
          <EditStoreDrawer store={editStore} open={!!editStore} onClose={() => setEditStore(null)} />
        </>
      )}
      <ShareEntityDrawer
        open={!!shareTarget}
        onOpenChange={v => { if (!v) setShareTarget(null); }}
        url={shareTarget?.url ?? ''}
        shareTitle={shareTarget?.title ?? ''}
      />
    </div>
  );
}

function OrderRow({ order, type, onUpdateStatus }: { order: any; type: 'buyer' | 'seller'; onUpdateStatus: (id: string, status: string) => void }) {
  const { t } = useTranslation();
  const listing = order.store_listings;
  /** Order status is a database slug; the pill wants the reader's language. */
  const statusKeys: Record<string, string> = {
    paid: 'stores.orderPaid',
    shipped: 'stores.orderShipped',
    completed: 'stores.orderCompleted',
    cancelled: 'stores.orderCancelled',
    disputed: 'stores.orderDisputed',
    pending: 'stores.orderPending',
  };
  const statusColors: Record<string, string> = {
    paid: 'bg-yellow-500/20 text-yellow-400',
    shipped: 'bg-blue-500/20 text-blue-400',
    completed: 'bg-green-500/20 text-green-400',
    cancelled: 'bg-red-500/20 text-red-400',
    disputed: 'bg-orange-500/20 text-orange-400',
  };

  return (
    <div className="flex items-center gap-3 border-b border-white/10 px-3 py-2.5 last:border-b-0">
      <div className="w-10 h-10 rounded-lg bg-white/10 overflow-hidden shrink-0">
        {(listing?.images as string[])?.[0] && <img src={(listing.images as string[])[0]} className="w-full h-full object-cover" alt="" />}
      </div>
      <div className="flex-1 min-w-0">
        <p className="text-sm font-medium truncate text-white">{listing?.title || t('stores.listing')}</p>
        <p className="text-xs text-zinc-400">{Number(order.amount).toLocaleString()} <DhbCoin /></p>
      </div>
      <span className={`text-[11px] px-2 py-0.5 rounded-full capitalize ${statusColors[order.status] || 'bg-white/10 text-zinc-400'}`}>
        {statusKeys[order.status] ? t(statusKeys[order.status]) : order.status}
      </span>
      {type === 'seller' && order.status === 'paid' && (
        <Button size="sm" variant="outline" onClick={() => onUpdateStatus(order.id, 'shipped')} className="text-xs h-7">
          <Package className="w-3 h-3 mr-1" /> {t('stores.ship')}
        </Button>
      )}
      {type === 'buyer' && order.status === 'shipped' && (
        <Button size="sm" variant="outline" onClick={() => onUpdateStatus(order.id, 'completed')} className="text-xs h-7">
          <ShoppingBag className="w-3 h-3 mr-1" /> {t('stores.received')}
        </Button>
      )}
    </div>
  );
}
