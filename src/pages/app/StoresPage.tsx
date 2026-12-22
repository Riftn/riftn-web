import { useTranslation as _useCopy } from 'react-i18next';
/**
 * Stores Page
 * ============
 * Peer-to-peer marketplace: Browse listings and manage your store.
 */

import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { SEOHead } from '@/components/SEOHead';
import { BrowseTab } from '@/components/app/stores/BrowseTab';
import { MyStoreTab } from '@/components/app/stores/MyStoreTab';
import { ShowAction, ShowPage } from '@/components/app/page-kit/Showroom';
import { useMyStores } from '@/hooks/use-stores';
import { useAuth } from '@/contexts/AuthContext';
import { Drawer, DrawerContent, DrawerHeader, DrawerTitle } from '@/components/ui/drawer';
import { ThemedIcon } from '@/components/app/war/WarHudIcon';
import Plus from '@/components/ui/cut-icons/add';
import ChevronRight from '@/components/ui/cut-icons/next';
import Search from '@/components/ui/cut-icons/search';
import { Package } from 'lucide-react';
import StoreFrontIcon from '@/components/ui/cut-icons/store';

export default function StoresPage() {
  const { t: _copy } = _useCopy();
  // ?tab=my-store opens on the seller's side (the "New order" notification links there).
  const [tab, setTab] = useState(() => (typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('tab') === 'my-store' ? 'my-store' : 'browse'));
  const { t } = useTranslation();
  const { isAuthenticated, openLoginModal } = useAuth();
  const { data: stores = [] } = useMyStores();
  const [createListingOpen, setCreateListingOpen] = useState(false);
  const [createStoreOpen, setCreateStoreOpen] = useState(false);
  const [plusOpen, setPlusOpen] = useState(false);
  const [searching, setSearching] = useState(false);
  const selling = tab === 'my-store';

  // One + for both jobs. "Add a product" without a store yet walks through
  // store setup first; the product form then opens on its own once the new
  // store exists, because createListingOpen stays set across the setup.
  const openStore = () => { setPlusOpen(false); setCreateListingOpen(false); setCreateStoreOpen(true); setTab('my-store'); };
  const addProduct = () => { setPlusOpen(false); setCreateStoreOpen(false); setCreateListingOpen(true); setTab('my-store'); };
  const storeLabel = stores.length > 1 ? t('stores.myStores') : t('stores.myStore');

  return (
    <div className="min-h-screen">
      <SEOHead
        title={_copy("copy.1cf3231bf634", { defaultValue: "Stores | Riftn" })}
        description={_copy("copy.1b2b527551e9", { defaultValue: "Browse and sell items on the Riftn peer-to-peer marketplace. Trade digital goods, merch, art, and services using tokens." })}
        url="https://riftn.com/app/stores"
        image="https://riftn.com/og/stores.jpg"
      />
      <h1 className="sr-only">{t('stores.title')}</h1>
      <ShowPage
        icon="stores"
        title={selling ? storeLabel : t('stores.title')}
        back={selling || undefined}
        onBack={selling ? () => setTab('browse') : undefined}
        actions={
          <>
            {!selling && (
              <>
                <ShowAction label={t('stores.searchListings')} active={searching} onClick={() => setSearching(!searching)}><Search /></ShowAction>
                <ShowAction label={storeLabel} onClick={() => setTab('my-store')}><StoreFrontIcon /></ShowAction>
              </>
            )}
            <ShowAction
              label={t('stores.plusLabel', { defaultValue: 'Open a store or add a product' })}
              onClick={() => (isAuthenticated ? setPlusOpen(true) : openLoginModal())}
            >
              <Plus />
            </ShowAction>
          </>
        }
      >
        {selling ? (
          <MyStoreTab
            createListingOpen={createListingOpen}
            onCreateListingClose={() => setCreateListingOpen(false)}
            createStoreOpen={createStoreOpen}
            onCreateStoreClose={() => setCreateStoreOpen(false)}
          />
        ) : (
          <BrowseTab searching={searching} onOpenStore={() => (isAuthenticated ? openStore() : openLoginModal())} />
        )}
      </ShowPage>

      <Drawer open={plusOpen} onOpenChange={setPlusOpen}>
        <DrawerContent column glass className="border-t border-white/10">
          <DrawerHeader className="border-b border-white/10">
            <DrawerTitle className="text-white">{t('stores.create', { defaultValue: 'Create' })}</DrawerTitle>
          </DrawerHeader>
          <div className="p-4">
            <button type="button" onClick={openStore}
              className="flex w-full items-center gap-3 rounded-xl px-4 py-3 text-left text-white [@media(hover:hover)]:hover:bg-white/10">
              <ThemedIcon icon="stores" alt="" className="h-5 w-5 shrink-0 object-contain" />
              <span className="flex-1">
                <span className="block text-sm font-semibold">{t('stores.openStore', { defaultValue: 'Open a store' })}</span>
                <span className="block text-xs text-white/55">{t('stores.openStoreHint', { defaultValue: 'Your own shop with one link to share' })}</span>
              </span>
              <ChevronRight className="h-4 w-4 text-white/40" />
            </button>
            <button type="button" onClick={addProduct}
              className="flex w-full items-center gap-3 rounded-xl px-4 py-3 text-left text-white [@media(hover:hover)]:hover:bg-white/10">
              <Package className="h-5 w-5 shrink-0" />
              <span className="flex-1">
                <span className="block text-sm font-semibold">{t('stores.addProduct', { defaultValue: 'Add a product' })}</span>
                <span className="block text-xs text-white/55">{stores.length > 0
                  ? t('stores.addProductHint', { defaultValue: 'Photos, price and stock' })
                  : t('stores.addProductNoStoreHint', { defaultValue: 'Set up your store first, then add it' })}</span>
              </span>
              <ChevronRight className="h-4 w-4 text-white/40" />
            </button>
          </div>
        </DrawerContent>
      </Drawer>
    </div>
  );
}
