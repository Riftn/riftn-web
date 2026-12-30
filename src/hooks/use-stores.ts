import { shortKey, shortKeyRange } from '@/lib/store-links';
import { readProducts } from "@/lib/store-csv";
import { useTranslation as _useCopy } from 'react-i18next';
/**
 * Stores Hooks
 * =============
 * React Query hooks for stores, listings, and orders.
 */

import { useQuery, useInfiniteQuery, useMutation, useQueryClient, type InfiniteData } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { withWalletHeader } from '@/lib/supabase-wallet-client';
import { useAuth } from '@/contexts/AuthContext';
import { toast } from 'sonner';
import i18n from 'i18next';
import { translateCopy as _translateCopy } from '@/i18n/copy';

// ── My Stores ──────────────────────────────────────────────
export function useMyStores() {
  const { walletAddress } = useAuth();
  return useQuery({
    queryKey: ['my-stores', walletAddress],
    queryFn: async () => {
      const { data, error } = await withWalletHeader(
        supabase.from('stores').select('*').eq('wallet_address', walletAddress!.toLowerCase()).order('created_at', { ascending: true }),
        walletAddress!
      );
      if (error) throw error;
      return data || [];
    },
    enabled: !!walletAddress,
  });
}

export function useCreateStore() {
  const { t: _copy } = _useCopy();
  const { walletAddress } = useAuth();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (params: { id?: string; name: string; description?: string; avatar_url?: string; banner_url?: string }) => {
      if (!walletAddress) throw new Error(_translateCopy("copy.76d1efbeed2d", { defaultValue: "Sign in first" }));
      const { data, error } = await withWalletHeader(
        supabase.from('stores').insert({
          ...(params.id ? { id: params.id } : {}),
          wallet_address: walletAddress.toLowerCase(),
          name: params.name,
          description: params.description || '',
          avatar_url: params.avatar_url || null,
          banner_url: params.banner_url || null,
        } as any).select().single(),
        walletAddress
      );
      if (error) throw error;
      return data;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['my-stores'] });
      toast.success(_copy("copy.b48875b564b2", { defaultValue: "Store created" }));
    },
    onError: (e: any) => toast.error(e.message),
  });
}

// ── Listings ──────────────────────────────────────────────
/**
 * The listings already on screen that also fit the new filter, while its own
 * load. Books under "Merch", followed by "nothing here", is worse than waiting.
 */
export function listingsThatFit(category?: string, search?: string) {
  return <T extends { title: string; category?: string | null }>(previous: InfiniteData<T[], number> | undefined) => {
    if (!previous) return undefined;
    const words = search?.trim().toLowerCase();
    const pages = previous.pages.map((page) => page.filter((listing) =>
      (!category || category === 'all' || listing.category === category) && (!words || listing.title.toLowerCase().includes(words))));
    return pages.some((page) => page.length) ? { ...previous, pages } : undefined;
  };
}

export function useBrowseListings(category?: string, sort?: string, search?: string) {
  const query = useInfiniteQuery({
    queryKey: ['store-listings-browse', 'paged', category, sort, search],
    initialPageParam: 0,
    queryFn: async ({ pageParam, signal }) => {
      let q = supabase.from('store_listings').select('*, stores(name, avatar_url, wallet_address)').eq('status', 'active');
      if (category && category !== 'all') q = q.eq('category', category);
      if (search) q = q.ilike('title', `%${search}%`);
      if (sort === 'price_asc') q = q.order('price', { ascending: true });
      else if (sort === 'price_desc') q = q.order('price', { ascending: false });
      else q = q.order('created_at', { ascending: false });
      q = q.order('id', { ascending: true }).range(pageParam, pageParam + 49);
      const { data, error } = await q.abortSignal(signal);
      if (error) throw error;
      return data || [];
    },
    placeholderData: (previous) => listingsThatFit(category, search)(previous),
    getNextPageParam: (lastPage, pages) => lastPage.length === 50 ? pages.length * 50 : undefined,
  });
  return { ...query, data: query.data?.pages.flat() };
}

export function useStoreById(storeId: string | undefined) {
  return useQuery({
    queryKey: ['store', storeId],
    queryFn: async () => {
      const range = shortKeyRange(storeId);
      if (range) {
        const { data, error } = await supabase.from('stores').select('*').gte('id', range[0]).lte('id', range[1]).limit(5);
        if (error) throw error;
        return data.find(s => shortKey(s.name, s.id) === storeId) ?? data[0] ?? null;
      }
      const { data, error } = await supabase
        .from('stores')
        .select('*')
        .eq('id', storeId!)
        .maybeSingle();
      if (error) throw error;
      return data;
    },
    enabled: !!storeId,
  });
}

export function useStoreListing(listingId: string | undefined) {
  const queryClient = useQueryClient();
  return useQuery({
    queryKey: ['store-listing', listingId],
    queryFn: async () => {
      const range = shortKeyRange(listingId);
      if (range) {
        const { data, error } = await supabase
          .from('store_listings')
          .select('*, stores(name, avatar_url, wallet_address)')
          .gte('id', range[0])
          .lte('id', range[1])
          .neq('status', 'deleted')
          .limit(5);
        if (error) throw error;
        return data.find(l => shortKey(l.title, l.id) === listingId) ?? data[0] ?? null;
      }
      const { data, error } = await supabase
        .from('store_listings')
        .select('*, stores(name, avatar_url, wallet_address)')
        .eq('id', listingId!)
        .neq('status', 'deleted')
        .maybeSingle();
      if (error) throw error;
      return data;
    },
    enabled: !!listingId,
    // Instant open from Browse: those rows use the exact same select shape,
    // so paint the clicked listing immediately while the fetch runs behind it.
    // The `previous` parameter carries the query's data type, so the cache hit
    // (same select shape at runtime) is returned as that type instead of
    // collapsing TData to `{ id: string }` for every consumer.
    placeholderData: (previous) => {
      for (const query of queryClient.getQueryCache().findAll({ queryKey: ['store-listings-browse'] })) {
        const cached = query.state.data as { pages?: Array<Array<{ id: string }>> } | undefined;
        const rows = cached?.pages?.flat();
        const hit = rows?.find?.(l => l.id === listingId);
        if (hit) return hit as typeof previous;
      }
      return undefined;
    },
  });
}

export function useStoreListings(storeId: string | undefined) {
  return useQuery({
    queryKey: ['store-listings', storeId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('store_listings')
        .select('*, stores(name, avatar_url, wallet_address)')
        .eq('store_id', storeId!)
        .eq('status', 'active')
        .order('created_at', { ascending: false });
      if (error) throw error;
      return data || [];
    },
    enabled: !!storeId,
  });
}

export function useMyListings() {
  const { walletAddress } = useAuth();
  return useQuery({
    queryKey: ['my-store-listings', walletAddress],
    queryFn: async () => {
      const { data, error } = await withWalletHeader(
        supabase.from('store_listings').select('*').eq('wallet_address', walletAddress!.toLowerCase()).neq('status', 'deleted').order('created_at', { ascending: false }),
        walletAddress!
      );
      if (error) throw error;
      return data || [];
    },
    enabled: !!walletAddress,
  });
}

export function useStoreImport() {
  const wallet = useAuth().walletAddress;
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ store, csv }: { store: { id: string; wallet_address: string }; csv: string }) => {
      if (!wallet || wallet.toLowerCase() !== store.wallet_address.toLowerCase()) throw new Error('Check the selected store.');
      const products = readProducts(csv);
      const hash = (await import('ethers')).id;
      // Stable store-scoped identifiers protect against retries after a lost response.
      const batch = products.map(product => {
        const key = hash(store.id + ':' + product.title.toLowerCase()).slice(2, 34);
        const id = [key.slice(0, 8), key.slice(8, 12), key.slice(12, 16), key.slice(16, 20), key.slice(20)].join('-');
        return {
          ...product, id, store_id: store.id, wallet_address: wallet.toLowerCase(),
          status: 'active', category: 'other', condition: 'new', images: [], is_digital: false,
        };
      });
      const { error } = await withWalletHeader(supabase.from('store_listings').insert(batch), wallet);
      if (error?.code === '23505') throw new Error('A product was already imported. Remove duplicate titles and retry.');
      if (error) throw new Error(error.message);
      return batch.length;
    },
    onSettled: () => {
      qc.invalidateQueries({ queryKey: ['my-store-listings'] });
      qc.invalidateQueries({ queryKey: ['store-listings-browse'] });
    },
  });
}

export function useCreateListing() {
  const { t: _copy } = _useCopy();
  const { walletAddress } = useAuth();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (params: {
      store_id: string;
      title: string;
      description?: string;
      price: number;
      category: string;
      images: string[];
      variants?: { id: string; label: string; price: number | null; stock: number | null }[];
      stock_quantity?: number | null;
      is_digital: boolean;
      digital_file_url?: string;
      condition: string;
      shipping_info?: string;
      external_url?: string | null;
      pod_provider?: string | null;
      status?: string;
    }) => {
      if (!walletAddress) throw new Error(_translateCopy("copy.76d1efbeed2d", { defaultValue: "Sign in first" }));
      const { data, error } = await withWalletHeader(
        supabase.from('store_listings').insert({
          ...params,
          wallet_address: walletAddress.toLowerCase(),
          images: params.images,
        } as any).select().single(),
        walletAddress
      );
      if (error) throw error;
      return data;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['my-store-listings'] });
      qc.invalidateQueries({ queryKey: ['store-listings-browse'] });
      toast.success(_copy("copy.c2e1e173fbc9", { defaultValue: "Listing created" }));
    },
    onError: (e: any) => toast.error(e.message),
  });
}

export function useUpdateListing() {
  const { walletAddress } = useAuth();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, ...updates }: { id: string; [key: string]: any }) => {
      if (!walletAddress) throw new Error(_translateCopy("copy.76d1efbeed2d", { defaultValue: "Sign in first" }));
      const { error } = await withWalletHeader(
        supabase.from('store_listings').update(updates as any).eq('id', id).eq('wallet_address', walletAddress.toLowerCase()).neq('status', 'deleted').select('id').single(),
        walletAddress
      );
      if (error) throw error;
    },
    onSuccess: (_, { id }) => {
      qc.invalidateQueries({ queryKey: ['store-listing', id] });
      qc.invalidateQueries({ queryKey: ['store-listings'] });
      qc.invalidateQueries({ queryKey: ['my-store-listings'] });
      qc.invalidateQueries({ queryKey: ['store-listings-browse'] });
    },
  });
}

// ── Orders ──────────────────────────────────────────────
export function useMyOrders(type: 'buyer' | 'seller') {
  const { walletAddress } = useAuth();
  return useQuery({
    queryKey: ['store-orders', type, walletAddress],
    queryFn: async () => {
      let q = supabase.from('store_orders').select('*, store_listings(title, images, price)');
      if (type === 'buyer') q = q.eq('buyer_address', walletAddress!.toLowerCase());
      else q = q.eq('seller_address', walletAddress!.toLowerCase());
      q = q.order('created_at', { ascending: false });
      const { data, error } = await withWalletHeader(q, walletAddress!);
      if (error) throw error;
      return data || [];
    },
    enabled: !!walletAddress,
  });
}

// Checkout records orders after verifying payment on the server.
export function useUpdateOrderStatus() {
  const { walletAddress } = useAuth();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, status }: { id: string; status: string }) => {
      if (!walletAddress) throw new Error(_translateCopy("copy.76d1efbeed2d", { defaultValue: "Sign in first" }));
      const { error } = await withWalletHeader(
        supabase.from('store_orders').update({ status } as any).eq('id', id),
        walletAddress
      );
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['store-orders'] });
    },
  });
}

// ── Update Store ──────────────────────────────────────────
export function useUpdateStore() {
  const { t: _copy } = _useCopy();
  const { walletAddress } = useAuth();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, ...updates }: { id: string; name?: string; description?: string; avatar_url?: string; banner_url?: string }) => {
      if (!walletAddress) throw new Error(_translateCopy("copy.76d1efbeed2d", { defaultValue: "Sign in first" }));
      const { error } = await withWalletHeader(
        supabase.from('stores').update(updates as any).eq('id', id),
        walletAddress
      );
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['my-stores'] });
      qc.invalidateQueries({ queryKey: ['store'] });
      toast.success(_copy("copy.494f351679ab", { defaultValue: "Store updated" }));
    },
    onError: (e: any) => toast.error(e.message),
  });
}

const STORE_IMAGE_MAX_BYTES = 20 * 1024 * 1024;
const STORE_IMAGE_MAX_WIDTH = 1600;

/**
 * Downscale a store image before it goes to storage. Phone photos arrive at
 * 4000px and several MB, and every buyer who opens the listing pays for that.
 * GIF and SVG pass through untouched (re-encoding would drop animation or
 * rasterise), and so does anything the re-encode fails to make smaller.
 */
export async function prepareStoreImage(file: File): Promise<File> {
  if (file.size > STORE_IMAGE_MAX_BYTES) {
    throw new Error(i18n.t('creatorFlow.imageTooLarge'));
  }
  if (!file.type.startsWith('image/') || file.type === 'image/gif' || file.type === 'image/svg+xml') {
    return file;
  }
  try {
    const { captureImageThumbnail } = await import('@/lib/editor/mediaStore');
    const { thumbnail } = await captureImageThumbnail(file, STORE_IMAGE_MAX_WIDTH, 'image/webp', 0.85);
    // A browser without a WebP encoder hands back PNG, which is usually larger.
    if (thumbnail.type !== 'image/webp' || thumbnail.size >= file.size) return file;
    const base = file.name.replace(/\.[^.]+$/, '') || 'image';
    return new File([thumbnail], `${base}.webp`, { type: 'image/webp' });
  } catch {
    return file;
  }
}

/** Store media paths are timestamped and never rewritten, so they can be cached for a year. */
export const STORE_MEDIA_CACHE_CONTROL = '31536000';

export async function uploadStoreMedia(rawFile: File, walletAddress: string): Promise<string> {
  const file = await prepareStoreImage(rawFile);
  const ext = file.name.split('.').pop() || 'jpg';
  const path = `${walletAddress.toLowerCase()}/${Date.now()}.${ext}`;
  const { error } = await supabase.storage
    .from('store-media')
    .upload(path, file, { upsert: true, cacheControl: STORE_MEDIA_CACHE_CONTROL });
  if (error) throw error;
  const { data } = supabase.storage.from('store-media').getPublicUrl(path);
  return data.publicUrl;
}
