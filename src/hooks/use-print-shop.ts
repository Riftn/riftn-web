import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';
import {
  connectPrintShop, disconnectPrintShop, getPrintShop, getPrintShopProduct, getPrintShopProducts, updatePrintShop, type PrintShop,
} from '@/lib/api/dehub/print-shop';
import { stableListingId } from '@/lib/store-listing-id';
import { withWalletHeader } from '@/lib/supabase-wallet-client';

export function usePrintShop() {
  const { walletAddress } = useAuth();
  return useQuery({
    queryKey: ['print-shop', walletAddress],
    queryFn: getPrintShop,
    enabled: !!walletAddress,
    retry: false,
  });
}

export function usePrintShopActions() {
  const { walletAddress } = useAuth();
  const qc = useQueryClient();
  const onSuccess = (shop: PrintShop) => qc.setQueryData(['print-shop', walletAddress], shop);
  return {
    connect: useMutation({
      mutationFn: connectPrintShop,
      onSuccess: (shop) => {
        onSuccess(shop);
        void qc.invalidateQueries({ queryKey: ['print-shop-products'] });
      },
    }),
    update: useMutation({ mutationFn: updatePrintShop, onSuccess }),
    disconnect: useMutation({ mutationFn: disconnectPrintShop, onSuccess }),
  };
}

export function usePrintShopProducts(enabled: boolean) {
  const { walletAddress } = useAuth();
  return useInfiniteQuery({
    queryKey: ['print-shop-products', walletAddress],
    queryFn: ({ pageParam }) => getPrintShopProducts(pageParam),
    initialPageParam: 0,
    getNextPageParam: (last) => last.next ?? undefined,
    enabled: enabled && !!walletAddress,
    retry: false,
  });
}

/**
 * Put a print shop product in the store, or bring its photos, options and
 * prices up to date. One product is always the same listing, so a second tap
 * can't make a copy. The seller's own title and description are kept.
 */
export function useListPrintShopProduct(storeId: string) {
  const { walletAddress } = useAuth();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ productId, listed }: { productId: string; listed: boolean }) => {
      if (!walletAddress) throw new Error('Not signed in');
      const wallet = walletAddress.toLowerCase();
      const product = await getPrintShopProduct(productId);
      const id = await stableListingId(storeId, `print-shop:${productId}`);
      const fresh = { images: product.images, price: product.priceUsd, variants: product.variants };
      const refresh = (extra: { status?: string } = {}) =>
        withWalletHeader(supabase.from('store_listings').update({ ...fresh, ...extra }).eq('id', id).eq('wallet_address', wallet), wallet);
      let { error } = listed
        ? await refresh()
        : await withWalletHeader(
            supabase.from('store_listings').insert({
              ...fresh, id, store_id: storeId, wallet_address: wallet, title: product.title, description: '',
              category: 'merch', condition: 'new', is_digital: false, stock_quantity: null, status: 'active',
            }),
            wallet,
          );
      // Listed before and removed since: bring it back.
      if (error?.code === '23505') ({ error } = await refresh({ status: 'active' }));
      if (error) throw new Error(error.message);
    },
    onSettled: () => {
      void qc.invalidateQueries({ queryKey: ['my-store-listings'] });
      void qc.invalidateQueries({ queryKey: ['store-listings-browse'] });
    },
  });
}
