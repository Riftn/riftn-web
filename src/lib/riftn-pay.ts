import { toast } from 'sonner';
import i18n from '@/i18n';
import { apiCall } from '@/lib/api/dehub/core';
import { getAppTokensConfig, getMyAppTokens, newAppTokenKey, toTokenAmount } from '@/lib/api/dehub/app-tokens';

/**
 * Paying Riftn itself from the Tokens balance: texts, multi-posting, stage
 * voices, dubbing, proposals and channel moves.
 *
 * The server answers with a receipt, which goes to the feature where a
 * transaction hash used to go (chain 0). The request key is saved before
 * anything is sent and kept until the feature has accepted the receipt, so a
 * retry, a reload or a lost answer gets the same receipt instead of a second
 * charge.
 */

export type RiftnPayPurpose = 'social' | 'voice-clone' | 'dub' | 'governance' | 'sms' | 'migration';

/** Where a chain id would go. */
export const TOKEN_CHAIN_ID = 0;

export interface RiftnPayment {
  txHash: string;
  chainId: typeof TOKEN_CHAIN_ID;
  /** Call once the feature took the receipt. The next purchase then gets its own. */
  done: () => void;
}

/** The balance is too small. Nothing was charged. */
export class TokensShortError extends Error {
  constructor(readonly amount: number, readonly held: number) {
    super(i18n.t('tokenPayments.notEnough', { amount: amount.toLocaleString(), held: Math.floor(held).toLocaleString() }));
    this.name = 'TokensShortError';
  }
}

const KEYS = 'riftn.tokenPayments';
const TRIES = 4;
const WAIT_MS = 1500;
/** Used when storage is blocked: a retry in this tab still finds its key. */
let memory: Record<string, string> = {};

function readKeys(): Record<string, string> {
  try {
    return { ...memory, ...(JSON.parse(localStorage.getItem(KEYS) || '{}') as Record<string, string>) };
  } catch {
    return memory;
  }
}

function writeKeys(next: Record<string, string>): void {
  try {
    localStorage.setItem(KEYS, JSON.stringify(next));
    memory = {};
  } catch {
    memory = next;
  }
}

function forget(slot: string): void {
  const next = readKeys();
  delete next[slot];
  writeKeys(next);
}

/** Send one payment with its saved key, asking again with the same key when the answer got lost. */
async function sendOnce<T>(
  slot: string,
  amount: number,
  check: () => Promise<boolean>,
  send: (key: string) => Promise<T>,
  wait: (ms: number) => Promise<unknown> = ms => new Promise(resolve => setTimeout(resolve, ms)),
): Promise<T> {
  const saved = readKeys()[slot];
  if (!saved && !(await check())) throw new Error(`${i18n.t('stores.tokensSoon')}. ${i18n.t('stores.tokensSoonHint')}`);
  const key = saved ?? newAppTokenKey();
  if (!saved) writeKeys({ ...readKeys(), [slot]: key });

  for (let attempt = 1; ; attempt++) {
    try {
      return await send(key);
    } catch (err) {
      const { httpStatus: status, errorCode: code, name } = err as { httpStatus?: number; errorCode?: string; name?: string };
      if (code === 'INSUFFICIENT' || name === 'PaymentRequiredError') {
        forget(slot);
        const held = await getMyAppTokens().then(me => Number(me.balance), () => 0);
        throw new TokensShortError(amount, held);
      }
      if (name === 'AuthenticationError') throw err;
      // A clear no means nothing was kept. A busy or missing server might have taken it: same key again.
      if (status !== undefined && status >= 400 && status < 500 && status !== 429) {
        forget(slot);
        throw err;
      }
      if (attempt >= TRIES) throw err;
      await wait(WAIT_MS * attempt);
    }
  }
}

/** Pay `amount` Tokens to Riftn. `item` names the one thing being bought, so its retry finds the same payment. */
export async function payRiftn(input: {
  wallet: string;
  purpose: RiftnPayPurpose;
  item: string;
  amount: number;
  /** False when the feature cannot read a Tokens receipt yet. */
  ready?: boolean;
  wait?: (ms: number) => Promise<unknown>;
}): Promise<RiftnPayment> {
  const amount = Math.ceil(input.amount);
  const slot = [input.wallet.toLowerCase(), input.purpose, input.item, amount].join('|');
  const paid = await sendOnce(slot, amount,
    async () => {
      if (input.ready === false) return false;
      const config = await getAppTokensConfig();
      return config.enabled && config.payRiftn === true;
    },
    key => apiCall<{ receipt: string }>('/api/app-tokens/pay', {
      method: 'POST', requiresAuth: true, body: { amount: toTokenAmount(amount), purpose: input.purpose, key },
    }),
    input.wait);
  return { txHash: paid.receipt, chainId: TOKEN_CHAIN_ID, done: () => forget(slot) };
}

/** Move Tokens into the Studio balance, 1,000 to the dollar. Moves once, however often the answer gets lost. */
export async function topUpStudio(wallet: string, tokens: number, wait?: (ms: number) => Promise<unknown>): Promise<void> {
  const slot = [wallet.toLowerCase(), 'studio', tokens].join('|');
  await sendOnce(slot, tokens, async () => (await getAppTokensConfig()).enabled,
    key => apiCall('/api/subscription-credits/from-app-tokens', { method: 'POST', requiresAuth: true, body: { tokens, key } }), wait);
  forget(slot);
}

/** Give Tokens to the DAO treasury. Given once, however often the answer gets lost. */
export async function contributeToDao(wallet: string, tokens: number, wait?: (ms: number) => Promise<unknown>): Promise<void> {
  const slot = [wallet.toLowerCase(), 'dao', tokens].join('|');
  await sendOnce(slot, tokens, async () => (await getAppTokensConfig()).dao === true,
    key => apiCall('/api/app-tokens/dao', { method: 'POST', requiresAuth: true, body: { amount: toTokenAmount(tokens), key } }), wait);
  forget(slot);
}

/** For a short balance: say so with a way to buy more. False for any other error, which the caller words itself. */
export function toastTokensShort(err: unknown, id?: string | number): boolean {
  if (!(err instanceof TokensShortError)) return false;
  toast.error(err.message, {
    id,
    duration: 12000,
    action: { label: i18n.t('badgeShowcase.buyTokens'), onClick: openBuyTokens },
  });
  return true;
}

function openBuyTokens(): void {
  window.history.pushState({}, '', '/app/buy');
  window.dispatchEvent(new PopStateEvent('popstate'));
}
