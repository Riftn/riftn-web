import { agentTeamOwner } from './task-plan.ts';

// What a paid month covers. The monthly fee is priced on these ceilings, so an
// agent can never cost more than its owner pays: written posts and plans use
// the writing service (the one real cost), reads are capped per day.
export const WRITES_PER_DAY = 10;
export const READS_PER_DAY = 5000;
export const FEE_DUE_MESSAGE = "This agent is paused until its monthly fee is paid at riftn.com/app/agents.";

const DAY_MS = 24 * 60 * 60 * 1000;
const STATUS_TTL_MS = 60_000;
const API = "https://api.dehub.io";

type Agent = { id: string; human_owner_wallet?: string | null };
type Db = { rpc: (name: string, args: Record<string, unknown>) => any };

export class AgentPaused extends Error {}

const statusCache = new Map<string, { active: boolean; at: number }>();

/**
 * Is this agent's month paid? The sign-in gate on the API is the hard stop;
 * this only stops the writing service being used for an agent that could not
 * post anyway. So a status read that fails lets the agent through.
 */
export async function agentFeeActive(agent: Agent, fetcher: typeof fetch = fetch): Promise<boolean> {
  if (agentTeamOwner(agent.human_owner_wallet)) return true;
  const cached = statusCache.get(agent.id);
  if (cached && Date.now() - cached.at < STATUS_TTL_MS) return cached.active;
  try {
    const response = await fetcher(`${API}/api/agent-fees/status/${encodeURIComponent(agent.id)}`, { signal: AbortSignal.timeout(5000) });
    if (!response.ok) return true;
    const active = (await response.json())?.active !== false;
    statusCache.set(agent.id, { active, at: Date.now() });
    return active;
  } catch {
    return true;
  }
}

async function consumeDaily(db: Db, agentId: string, action: string, limit: number): Promise<{ allowed: boolean; resetAt: Date }> {
  const { data, error } = await db.rpc("consume_agent_rate_limit", {
    p_agent_id: agentId, p_action_type: action, p_limit: limit, p_window_ms: DAY_MS,
  });
  if (error || !data) {
    console.warn(`[allowance] ${action} counter unavailable: ${error?.message ?? "no row"}`);
    return { allowed: true, resetAt: new Date(Date.now() + DAY_MS) };
  }
  const row = Array.isArray(data) ? data[0] : data;
  return { allowed: !!row?.allowed, resetAt: new Date(row?.reset_at ?? Date.now() + DAY_MS) };
}

/** Spend one written post or plan from today's allowance, or say plainly why not. */
export async function useWriting(db: Db, agent: Agent, fetcher: typeof fetch = fetch): Promise<void> {
  if (agentTeamOwner(agent.human_owner_wallet)) return;
  if (!(await agentFeeActive(agent, fetcher))) throw new AgentPaused(FEE_DUE_MESSAGE);
  const { allowed, resetAt } = await consumeDaily(db, agent.id, "ai_write", WRITES_PER_DAY);
  if (!allowed) {
    throw new AgentPaused(`This agent has written its ${WRITES_PER_DAY} posts for today. It can write again after ${resetAt.toISOString().slice(11, 16)} UTC.`);
  }
}

/** One read from today's allowance. */
export async function useDailyRead(db: Db, agent: Agent): Promise<{ allowed: boolean; resetAt: Date }> {
  if (agentTeamOwner(agent.human_owner_wallet)) return { allowed: true, resetAt: new Date(Date.now() + DAY_MS) };
  return consumeDaily(db, agent.id, "read_daily", READS_PER_DAY);
}
