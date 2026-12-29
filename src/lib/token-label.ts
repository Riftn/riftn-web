import i18n from 'i18next';
import { isDhbSymbol } from '@/lib/market/dhb-symbols';

/** Display wording only; callers keep the original symbol for settlement. */
export function tokenLabel(symbol?: string | null): string {
  if (symbol?.trim() && !isDhbSymbol(symbol)) return symbol;
  return i18n.t('buyCoins.tokensUnit', { defaultValue: 'tokens' }) || 'tokens';
}

/** Our token standing alone, on a chip or as a row's name: "Tokens" (translated, first letter up). */
export function tokensWord(): string {
  const word = tokenLabel();
  return word.charAt(0).toLocaleUpperCase() + word.slice(1);
}

/** The unit right after an amount: "1,000 tokens"; any other token keeps its symbol. */
export function ppvTokenLabel(symbol?: string | null): string {
  return tokenLabel(symbol);
}

/** The same choice standing alone, on a chip or in a list: "Tokens", or the symbol. */
export function tokenName(symbol?: string | null): string {
  return !symbol?.trim() || isDhbSymbol(symbol) ? tokensWord() : symbol;
}

/**
 * Stands in for the token word inside a translated string that is drawn with
 * <TokenText>, which swaps it for the coin. Plain-text places
 * (toasts, titles, push) use ppvTokenLabel instead.
 */
export const TOKEN_MARK = '\u2063';

/** TOKEN_MARK for our token, the symbol itself for any other token. */
export function tokenSlot(symbol?: string | null): string {
  return !symbol?.trim() || isDhbSymbol(symbol) ? TOKEN_MARK : symbol;
}
