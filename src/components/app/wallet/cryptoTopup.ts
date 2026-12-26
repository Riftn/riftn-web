import { useAppTokensConfig } from '@/hooks/use-app-tokens';

export const CRYPTO_TOKEN_PACKS = [1_000, 5_000, 10_000, 25_000, 50_000, 100_000] as const;
export const packUsd = (tokens: number) => `$${(tokens / 1000).toLocaleString(undefined, { minimumFractionDigits: 0, maximumFractionDigits: 2 })}`;
/** The three smallest packs that cover what is missing. Empty when none does. */
export const packsFor = (missing: number) => CRYPTO_TOKEN_PACKS.filter(pack => pack >= missing).slice(0, 3);

const inAppWebView = () => typeof window !== 'undefined' && 'ReactNativeWebView' in window;

/** Whether the server sells Tokens on the web right now, and this is not the app. */
export function useCryptoTopupEnabled(enabled = true): boolean {
  return useAppTokensConfig(enabled).data?.cryptoTopup === true && !inAppWebView();
}

/** Like useCryptoTopupEnabled, but 'loading' until the server answers. */
export function useCryptoTopupState(enabled = true): 'loading' | 'on' | 'off' {
  const config = useAppTokensConfig(enabled);
  if (inAppWebView()) return 'off';
  if (config.data?.cryptoTopup === true) return 'on';
  return config.isPending ? 'loading' : 'off';
}
