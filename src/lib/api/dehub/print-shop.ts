import { apiCall } from './core';

/** The shops a seller can connect. Same shapes in riftn-mobile services/print-shop.service.ts. */
export type ShopProvider = 'printful' | 'printify' | 'gelato' | 'woocommerce' | 'shopify';

export interface PrintShop {
  provider: ShopProvider;
  connected: boolean;
  /** This account's print shop is set up by the team, not here. */
  managed?: boolean;
  enabled?: boolean;
  storeName?: string;
  keyHint?: string;
  dailyLimitUsd?: number;
  perPersonWeekly?: number;
  spentTodayUsd?: number;
}

export interface PrintShopRow {
  id: string;
  title: string;
  image: string | null;
  options: number;
}

export interface PrintShopProduct {
  id: string;
  title: string;
  images: string[];
  /** Null when the shop gave no price we can use: the seller types one. */
  priceUsd: number | null;
  suggestedUsd?: number;
  variants: { id: string; label: string; price: number | null; stock: null }[];
}

const PRINTFUL = '/api/print-shop';
const LINKS = '/api/shop-links';
const path = (provider: ShopProvider) => (provider === 'printful' ? PRINTFUL : `${LINKS}/${provider}`);

const named = async (provider: ShopProvider, call: Promise<Omit<PrintShop, 'provider'>>): Promise<PrintShop> => ({ ...(await call), provider });

/** Printful first. The others show up once the server knows them. */
export async function getPrintShops(): Promise<PrintShop[]> {
  const [printful, others] = await Promise.all([
    named('printful', apiCall<PrintShop>(PRINTFUL, { requiresAuth: true })),
    apiCall<{ shops: PrintShop[] }>(LINKS, { requiresAuth: true }).then((r) => r.shops ?? [], () => []),
  ]);
  return [printful, ...others];
}

export const connectPrintShop = (provider: ShopProvider, keys: Record<string, string>) =>
  named(provider, apiCall<PrintShop>(path(provider), { method: 'POST', body: keys, requiresAuth: true, timeoutMs: 60_000 }));
export const updatePrintShop = (provider: ShopProvider, body: { enabled?: boolean; dailyLimitUsd?: number; perPersonWeekly?: number }) =>
  named(provider, apiCall<PrintShop>(path(provider), { method: 'PATCH', body, requiresAuth: true }));
export const disconnectPrintShop = (provider: ShopProvider) =>
  named(provider, apiCall<PrintShop>(path(provider), { method: 'DELETE', requiresAuth: true }));
export const getPrintShopProducts = (provider: ShopProvider, from: string) =>
  apiCall<{ products: PrintShopRow[]; next: string | number | null }>(`${path(provider)}/products`, {
    params: provider === 'printful' ? { offset: from || '0' } : { cursor: from }, requiresAuth: true, timeoutMs: 45_000,
  });
export const getPrintShopProduct = (provider: ShopProvider, id: string) =>
  apiCall<PrintShopProduct>(`${path(provider)}/products/${id}`, { requiresAuth: true, timeoutMs: 60_000 });
