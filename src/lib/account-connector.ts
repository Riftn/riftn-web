import { useCallback, useContext } from 'react';
import { useTranslation } from 'react-i18next';
import { AuthContext } from '@/contexts/AuthContext';
import { ensureFreshToken } from '@/lib/api/dehub/core';

/**
 * Apps connected to an account: what they may do, and the calls riftn.com makes
 * to show, change and end them. The rules live in server/account-mcp-auth.js.
 */

export interface Connection {
  id: string;
  client_name: string;
  scopes: string[];
  expires_at: number;
  kind?: string;
  hint?: string;
  host?: string;
  /** ChatGPT connections can't pay. */
  chatgpt?: boolean;
  used_at?: number;
  daily_tokens?: number;
  spent_today?: number;
}
export interface ConnectionRequest {
  client_name: string;
  callback_origin: string;
  scopes: string[];
  trusted?: boolean;
  on_device?: boolean;
  client_host?: string;
  suggested?: string[];
  token_limits?: number[];
  token_limit?: number;
}
export interface PaymentRequest {
  id: string;
  app: string;
  what: string;
  to: string;
  tokens: number;
  status: 'needs_approval' | 'ready' | 'paying' | 'done' | 'failed' | 'unknown';
  error?: string;
}
export interface Activity { at: number; app: string; title: string; ok: boolean; as?: string; url?: string; tokens?: number }

/** How many Tokens a day a connection may spend without asking on Riftn. 0 asks every time. */
export const TOKEN_LIMITS = [0, 1_000, 5_000, 10_000, 50_000, 100_000, 500_000];
export const TOKEN_LIMIT = 5_000;
const SPENDING = ['dehub:spend', 'dehub:ads'];
export const paysWithTokens = (scopes: string[]) => scopes.some(scope => SPENDING.includes(scope));

/** Every permission, in the order it is shown: the everyday ones first, private and paying ones last. */
export const PERMISSIONS = [
  { scope: 'dehub:read', key: 'Read', title: 'See your account, files and numbers' },
  { scope: 'dehub:social', key: 'Social', title: 'Post, comment and follow for you' },
  { scope: 'dehub:profile', key: 'Profile', title: 'Edit your profile and alerts' },
  { scope: 'dehub:community', key: 'Community', title: 'Communities, events and shops' },
  { scope: 'dehub:generate', key: 'Generate', title: 'Use your Creator Studio balance' },
  { scope: 'dehub:moderation', key: 'Moderation', title: 'Block, mute and report' },
  { scope: 'dehub:agents', key: 'Agents', title: 'Act as your agents' },
  { scope: 'dehub:money', key: 'Money', title: 'See your tokens and earnings' },
  { scope: 'dehub:messages', key: 'Messages', title: 'Read and send messages' },
  { scope: 'dehub:gpu', key: 'Gpu', title: 'Rent GPUs on your network account' },
  { scope: 'dehub:spend', key: 'Spend', title: 'Pay with your tokens' },
  { scope: 'dehub:ads', key: 'Ads', title: 'Run ads with your tokens' },
] as const;
/** The ones worth naming next to a linked app: acting for others, private chats and paying. */
const NAMED = ['dehub:agents', 'dehub:messages', 'dehub:gpu', ...SPENDING];
export const namedPermissions = (scopes: string[]) => PERMISSIONS.filter(({ scope }) => NAMED.includes(scope) && scopes.includes(scope));

export function useConnector() {
  const { t } = useTranslation();
  // The state gallery has no AuthProvider, so read the context directly.
  const walletAddress = useContext(AuthContext)?.walletAddress;
  return useCallback(async (route: string, body: object = {}) => {
    const token = await ensureFreshToken();
    const response = await fetch(`/mcp/oauth/${route}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-dehub-token': token, ...(walletAddress ? { 'x-wallet-address': walletAddress } : {}) },
      body: JSON.stringify(body),
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.error_description || data.error || t('accountConnect.failed'));
    return data;
  }, [t, walletAddress]);
}

/** Where an app wants people sent back to, written the way the server shows it on the approval screen. */
export function callbackOrigin(address: string) {
  const { protocol, host } = new URL(address);
  return host ? `${protocol}//${host}` : protocol;
}
