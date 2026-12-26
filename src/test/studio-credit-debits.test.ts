// @vitest-environment node
/** One payment, one run: the studio's in-app balance and the dubbing tabs. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const db: { from: ReturnType<typeof vi.fn>; rpc: ReturnType<typeof vi.fn> } = { from: vi.fn(), rpc: vi.fn() };
vi.mock('../../supabase/functions/_shared/auth.ts', () => ({
  jsonResponse: (body: unknown, status = 200) => Response.json(body, { status }),
  guardPaidEndpoint: vi.fn(async () => ({ ok: true, wallet: '0xme' })),
  rateLimitByIp: vi.fn(async () => null),
  checkRateLimit: vi.fn(async () => ({ allowed: true })),
  callerIp: () => '203.0.113.7',
  handleCorsPreflight: () => null,
  serviceClient: () => db,
}));
vi.mock('../../supabase/functions/_shared/byok.ts', () => ({ userProviderKey: vi.fn(async () => null) }));
vi.mock('../../supabase/functions/_shared/generation-terminal.ts', () => ({ refundJournalledGeneration: vi.fn(), transitionGeneration: vi.fn() }));
vi.mock('../../supabase/functions/_shared/dhb-transfer.ts', () => ({ DHB_TREASURY: '0xtreasury', claimDhbPayment: vi.fn(async (hash: string) => ({ ok: true, chain: 'App', dhb: 500, hash })) }));
vi.mock('../../supabase/functions/_shared/dub-entitlement.ts', () => ({ signEntitlement: vi.fn() }));
vi.mock('../../supabase/functions/_shared/call-room.ts', () => ({ callRoom: (id: string) => id.startsWith('call-') ? id : null, mayTalkInCall: vi.fn() }));

const CLIENT_ID = '0f1e2d3c-4b5a-4678-9abc-def012345678';
beforeEach(() => {
  vi.resetModules();
  vi.stubGlobal('Deno', { env: { get: () => 'test' } });
  db.from.mockReset();
  db.rpc.mockReset().mockResolvedValue({ error: null });
});
afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });

describe('paying a run from the balance', () => {
  const run = async (actionType: string) => {
    const path = '../../supabase/functions/_shared/ai-payment-guard';
    const { chargeCredits } = await import(/* @vite-ignore */ path);
    const debit = vi.fn(async (..._args: unknown[]) => 'debited' as const);
    const options = { kind: 'tool' as const, modelId: 'music', actionType, rateLimit: { limit: 1, windowMs: 1 } };
    for (let i = 0; i < 2; i++) expect((await chargeCredits('0xme', 100, options, { clientJobId: CLIENT_ID }, { db: db as never, debit: debit as never })).ok).toBe(true);
    return debit.mock.calls.map((c) => c[2]);
  };
  it('takes the price of every run that keeps no job of its own', async () => {
    const keys = await run('elevenlabs-music');
    expect(new Set(keys).size).toBe(2);
    expect(keys).not.toContain(`ai:${CLIENT_ID}`);
    expect(db.from).not.toHaveBeenCalled();
  });
  it('still ties a journalled run to the id the studio gave it', async () => {
    db.from.mockReturnValue({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: null, error: null }) }) }) });
    expect(await run('generate-image')).toEqual([`ai:${CLIENT_ID}`, `ai:${CLIENT_ID}`]);
  });
});

describe('closing a dubbing tab', () => {
  const settle = async (closedIn: string | null) => {
    const update = vi.fn(() => ({ eq: () => ({ ilike: () => ({ is: async () => ({ error: null }) }) }) }));
    db.from.mockImplementation((table: string) => ({
      select: (columns: string) => columns === 'settled_ref'
        ? { eq: () => ({ limit: async () => ({ data: table === closedIn ? [{ settled_ref: 'x' }] : [], error: null }) }) }
        : { eq: () => ({ ilike: () => ({ order: () => ({ limit: () => ({ maybeSingle: async () => ({ data: { minutes: 5, price_dhb_per_min: 100, settled_at: null } }) }) }) }) }) },
      update,
    }));
    let handler!: (request: Request) => Promise<Response>;
    vi.stubGlobal('Deno', { env: { get: () => 'test' }, serve: (value: typeof handler) => { handler = value; } });
    vi.spyOn(console, 'log').mockImplementation(() => {});
    const path = '../../supabase/functions/dub-session/index.ts';
    await import(/* @vite-ignore */ path);
    const response = await handler(new Request('https://edge.test/dub-session', { method: 'POST', body: JSON.stringify({ action: 'settle', spaceId: 'call-1', txHash: `0x${'1'.repeat(64)}` }) }));
    return { status: response.status, update };
  };
  it('takes one payment for one tab, wherever the other tab was', async () => {
    const reused = await settle('stage_dub_usage');
    expect(reused.status).toBe(402);
    expect(reused.update).not.toHaveBeenCalled();
  });
  it('closes on a payment of its own', async () => {
    const paid = await settle(null);
    expect(paid.status).toBe(200);
    expect(paid.update).toHaveBeenCalledTimes(1);
  });
});
