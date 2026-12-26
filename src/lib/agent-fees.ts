import { apiCall } from '@/lib/api/dehub/core';

/**
 * Monthly running fee for owner-made agents. Prices, balances and each
 * agent's paid month come from the API; payments are made and checked there.
 */

export interface AgentFeePrice {
  tier: string | null;
  usdCents: number;
  tokens: number;
}

export interface AgentFeeState {
  id: string;
  paidUntil: string | null;
  active: boolean;
  autoRenew: boolean;
  renewError: string | null;
}

export interface AgentFeeOverview {
  enabled: boolean;
  exempt: boolean;
  price: AgentFeePrice;
  ladder: AgentFeePrice[];
  days: number;
  writesPerDay: number;
  tokensEnabled: boolean;
  tokenBalance: number | null;
  studioUsd: number;
  agents: AgentFeeState[];
}

export type AgentFeeMethod = 'tokens' | 'studio';

export function fetchAgentFees(): Promise<AgentFeeOverview> {
  return apiCall<AgentFeeOverview>('/api/agent-fees', { requiresAuth: true });
}

export function payAgentFee(input: { agentId: string; method: AgentFeeMethod; key: string }) {
  return apiCall<{ agentId: string; paidUntil: string; active: boolean }>('/api/agent-fees/pay', {
    method: 'POST', body: input, requiresAuth: true,
  });
}

export function setAgentAutoRenew(agentId: string, on: boolean) {
  return apiCall<{ agentId: string; autoRenew: boolean }>('/api/agent-fees/auto-renew', {
    method: 'POST', body: { agentId, on }, requiresAuth: true,
  });
}

/** A fresh key for each press, so a retry of the same press never pays twice. */
export const agentFeeKey = () =>
  (typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2)}`).replace(/[^\w-]/g, '');

/** Money stays exact: "15,000". */
export const feeTokens = (amount: number) => Math.round(amount).toLocaleString('en-US'); // exact-number

export const feeUsd = (usdCents: number) => (usdCents / 100).toFixed(2);
