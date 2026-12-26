import { AgentPaused, agentFeeActive, FEE_DUE_MESSAGE, useWriting, WRITES_PER_DAY } from './fee-allowance.ts';
import { AGENT_OWNER } from './task-plan.ts';

const assert = (value: unknown, description: string) => { if (!value) throw new Error(description); };
const db = (allowed: boolean) => { const calls: any[] = []; return { calls, rpc: (_name: string, args: any) => { calls.push(args); return Promise.resolve({ data: [{ allowed, reset_at: '2026-12-01T09:30:00Z' }], error: null }); } }; };
const status = (active: boolean): typeof fetch => (() => Promise.resolve(new Response(JSON.stringify({ active })))) as any;

Deno.test('team agents write without a fee or allowance', async () => {
  const store = db(false);
  await useWriting(store, { id: 'team', human_owner_wallet: AGENT_OWNER }, status(false));
  assert(store.calls.length === 0, 'team agent spent the allowance');
});

Deno.test('an unpaid agent is paused before the writing service is used', async () => {
  const store = db(true);
  let reason = '';
  try { await useWriting(store, { id: 'unpaid-1', human_owner_wallet: '0x1' }, status(false)); } catch (error) { if (error instanceof AgentPaused) reason = error.message; }
  assert(reason === FEE_DUE_MESSAGE, 'unpaid agent was not paused');
  assert(store.calls.length === 0, 'unpaid agent spent the allowance');
});

Deno.test('a paid agent spends the daily allowance and stops when it is used', async () => {
  const ok = db(true);
  await useWriting(ok, { id: 'paid-1', human_owner_wallet: '0x1' }, status(true));
  assert(ok.calls[0].p_limit === WRITES_PER_DAY && ok.calls[0].p_action_type === 'ai_write', 'wrong counter');
  let reason = '';
  try { await useWriting(db(false), { id: 'paid-2', human_owner_wallet: '0x1' }, status(true)); } catch (error) { reason = (error as Error).message; }
  assert(reason.includes('09:30 UTC'), 'used allowance did not stop writing');
});

Deno.test('a fee status that cannot be read lets the agent through', async () => {
  const down = (() => Promise.reject(new Error('offline'))) as unknown as typeof fetch;
  assert(await agentFeeActive({ id: 'down-1', human_owner_wallet: '0x1' }, down), 'status outage paused the agent');
});
