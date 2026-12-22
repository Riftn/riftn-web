import { apiCall } from './core';

/** A seller's own Printful store. Same shapes in riftn-mobile services/print-shop.service.ts. */
export interface PrintShop {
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
  priceUsd: number;
  variants: { id: string; label: string; price: number; stock: null }[];
}

const PATH = '/api/print-shop';

export const getPrintShop = () => apiCall<PrintShop>(PATH, { requiresAuth: true });
export const connectPrintShop = (apiKey: string) =>
  apiCall<PrintShop>(PATH, { method: 'POST', body: { apiKey }, requiresAuth: true, timeoutMs: 30_000 });
export const updatePrintShop = (body: { enabled?: boolean; dailyLimitUsd?: number; perPersonWeekly?: number }) =>
  apiCall<PrintShop>(PATH, { method: 'PATCH', body, requiresAuth: true });
export const disconnectPrintShop = () => apiCall<PrintShop>(PATH, { method: 'DELETE', requiresAuth: true });
export const getPrintShopProducts = (offset: number) =>
  apiCall<{ products: PrintShopRow[]; next: number | null }>(`${PATH}/products`, { params: { offset }, requiresAuth: true, timeoutMs: 30_000 });
export const getPrintShopProduct = (id: string) =>
  apiCall<PrintShopProduct>(`${PATH}/products/${id}`, { requiresAuth: true, timeoutMs: 30_000 });
