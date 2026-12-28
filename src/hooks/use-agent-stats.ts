/**
 * MCP agent stats
 * ===============
 * Counts the agents people have made at /app/agents (the `ai_agents` table)
 * for the Community half of /stats. The table is publicly listable, so this is
 * a plain signed-out read of one timestamp per agent, counted here.
 *
 * `last_active_at` is touched by the MCP server whenever an agent calls a
 * tool, so "active" means it actually did something in that window.
 */

import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';

export interface AgentStats {
  total: number;
  activeWeek: number;
  activeMonth: number;
  everUsed: number;
}

const DAY_MS = 86_400_000;

async function fetchAgentStats(): Promise<AgentStats> {
  const { data, error } = await supabase.from('ai_agents').select('last_active_at').limit(10_000);
  if (error) throw error;

  const now = Date.now();
  const rows = (data ?? []) as { last_active_at: string | null }[];
  const within = (days: number) =>
    rows.filter((r) => r.last_active_at && now - new Date(r.last_active_at).getTime() <= days * DAY_MS).length;

  return {
    total: rows.length,
    activeWeek: within(7),
    activeMonth: within(30),
    everUsed: rows.filter((r) => r.last_active_at).length,
  };
}

export function useAgentStats() {
  return useQuery({
    queryKey: ['agent-stats'],
    queryFn: fetchAgentStats,
    refetchInterval: 60_000,
    refetchOnWindowFocus: true,
    staleTime: 45_000,
    retry: 1,
  });
}
