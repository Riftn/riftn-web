import { packsFor, useCryptoTopupEnabled } from '@/components/app/wallet/cryptoTopup';

/** The job waiting for Tokens, as its paywall describes it. */
export type TopUpJob = {
  kind: 'video' | 'image' | 'audio';
  /** The model, and what it will make: "8 seconds". */
  name: string;
  detail?: string;
  prompt?: string;
  picture?: string;
  /** Other models for the same job, with their prices, and how to switch to one. */
  models?: { id: string; name: string; note?: string; tokens: number }[];
  onModel?: (id: string) => void;
};

/** Whether running short is answered by adding Tokens and creating in one go. */
export function useTopUpAndCreate({ open, short, cost, held }: { open: boolean; short: boolean; cost: number; held: number }) {
  const on = useCryptoTopupEnabled(open);
  return open && short && on && packsFor(cost - held).length > 0;
}
