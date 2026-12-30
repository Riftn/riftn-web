// @vitest-environment node
/** What the site pays network fees for, and where it stops. */
import { beforeAll, beforeEach, afterAll, describe, expect, it, vi } from 'vitest';
import { BANDS, CHAINS, isAllowed, judgeSponsorship, operationCostUsd } from '../../supabase/functions/pimlico-rpc/policy';

const checkRateLimit = vi.fn();
vi.mock('../../supabase/functions/_shared/auth.ts', () => ({
  corsHeaders: {},
  callerIp: () => '203.0.113.7',
  serviceClient: () => ({}),
  jsonResponse: (body: unknown, status = 200) => Response.json(body, { status }),
  rateLimitByIp: vi.fn(async () => null),
  checkRateLimit: (...args: unknown[]) => checkRateLimit(...args),
}));

const SENDER = '0x00000000000000000000000000000000000000AA';
const hex = (n: number | bigint) => `0x${n.toString(16)}`;
/** A million gas at `gwei`, laid out the way the wallet library sends it. */
const operation = (gwei: number, over: Record<string, unknown> = {}) => ({
  sender: SENDER, nonce: '0x1', callData: '0x',
  callGasLimit: hex(700_000), verificationGasLimit: hex(150_000), preVerificationGas: hex(100_000),
  paymasterVerificationGasLimit: hex(40_000), paymasterPostOpGasLimit: hex(10_000),
  maxFeePerGas: hex(Math.round(gwei * 1e9)), maxPriorityFeePerGas: '0x1', ...over,
});
const params = (chainId: number, op: unknown) => [op, '0x0000000071727de22e5e9d8baf0edac6f37da032', hex(chainId), {}];

describe('what an operation costs', () => {
  it('adds up every gas limit the signature covers', () => {
    // 1,000,000 gas at 1 gwei = 0.001 ETH.
    expect(operationCostUsd(CHAINS[8453], operation(1))).toBeCloseTo(4, 6);
  });
  it('cannot be read off an operation that leaves its limits out', () => {
    expect(operationCostUsd(CHAINS[8453], operation(1, { callGasLimit: undefined }))).toBeNull();
    expect(operationCostUsd(CHAINS[8453], operation(1, { maxFeePerGas: '0x0' }))).toBeNull();
    expect(operationCostUsd(CHAINS[8453], operation(1, { maxFeePerGas: 1000 }))).toBeNull();
    expect(judgeSponsorship(8453, params(8453, operation(1, { preVerificationGas: undefined })))).toMatchObject({ ok: false });
  });
});

describe('what is covered', () => {
  // Fee quotes read from each chain on an ordinary afternoon, tripled.
  it.each([[8453, 0.03], [56, 0.2], [4663, 0.09], [5042, 100], [137, 1200]])('ordinary operations on chain %i', (chainId, gwei) => {
    expect(judgeSponsorship(chainId, params(chainId, operation(gwei)))).toMatchObject({ ok: true, wallet: SENDER.toLowerCase() });
  });
  it('never pays on Ethereum, however cheap the operation', () => {
    expect(judgeSponsorship(1, params(1, operation(0.0001)))).toMatchObject({ ok: false });
  });
  it('gives dearer operations fewer turns', () => {
    const band = (gwei: number, chainId = 8453) => {
      const verdict = judgeSponsorship(chainId, params(chainId, operation(gwei)));
      return verdict.ok === true ? verdict.band.name : verdict.reason;
    };
    expect(band(0.05)).toBe('small');
    expect(band(0.5)).toBe('medium');
    expect(band(5)).toBe('Operation costs more than we cover');
    for (let i = 1; i < BANDS.length; i++) {
      expect(BANDS[i].perWallet).toBeLessThan(BANDS[i - 1].perWallet);
      expect(BANDS[i].everyone).toBeLessThan(BANDS[i - 1].everyone);
    }
  });
  it('refuses an operation meant for another chain', () => {
    expect(judgeSponsorship(8453, params(1, operation(0.01)))).toMatchObject({ ok: false });
  });
  it('passes on only the calls the wallet library makes', () => {
    for (const method of ['eth_estimateUserOperationGas', 'eth_sendUserOperation', 'eth_getUserOperationReceipt', 'pimlico_getUserOperationGasPrice', 'pm_getPaymasterStubData', 'pm_getPaymasterData']) expect(isAllowed(method)).toBe(true);
    for (const method of ['pm_sponsorUserOperation', 'pimlico_sendCompressedUserOperation', 'pm_anything', 'eth_call', '', undefined]) expect(isAllowed(method)).toBe(false);
  });
});

describe('the relay', () => {
  let handler: (request: Request) => Promise<Response>;
  const upstream = vi.fn();
  beforeAll(async () => {
    vi.stubGlobal('Deno', { serve: (value: typeof handler) => { handler = value; }, env: { get: () => 'key' } });
    const path = '../../supabase/functions/pimlico-rpc/index.ts';
    await import(/* @vite-ignore */ path);
  });
  beforeEach(() => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    vi.spyOn(console, 'error').mockImplementation(() => {});
    upstream.mockReset().mockImplementation(async () => Response.json({ jsonrpc: '2.0', id: 1, result: {} }));
    vi.stubGlobal('fetch', upstream);
    checkRateLimit.mockReset().mockResolvedValue({ allowed: true });
  });
  afterAll(() => vi.unstubAllGlobals());
  const call = (body: unknown, chainId = 8453) => handler(new Request(`https://edge.test/functions/v1/pimlico-rpc/v2/${chainId}/rpc`, { method: 'POST', body: JSON.stringify(body) }));
  const sign = (op: unknown, chainId = 8453) => ({ jsonrpc: '2.0', id: 7, method: 'pm_getPaymasterData', params: params(chainId, op) });

  it('signs an ordinary operation and counts it for the caller, the wallet and everyone', async () => {
    expect(await (await call(sign(operation(0.01)))).json()).toMatchObject({ result: {} });
    expect(upstream).toHaveBeenCalledTimes(1);
    expect(checkRateLimit.mock.calls.map((c) => c[1])).toEqual(['ip:203.0.113.7', SENDER.toLowerCase(), 'everyone']);
  });
  it('answers in words both apps know once a limit is reached, without asking for a signature', async () => {
    checkRateLimit.mockImplementation(async (_db: unknown, bucket: string) => ({ allowed: bucket !== 'everyone' }));
    const answer = await call(sign(operation(0.01)));
    expect(answer.status).toBe(200);
    expect(await answer.json()).toMatchObject({ id: 7, error: { code: -32000, message: expect.stringMatching(/insufficient balance for sponsorship/i) } });
    expect(upstream).not.toHaveBeenCalled();
  });
  it('never signs an operation that costs too much, or hides what it costs', async () => {
    for (const op of [operation(40), operation(0.01, { callGasLimit: undefined })]) {
      expect(await (await call(sign(op))).json()).toMatchObject({ error: { code: -32000 } });
    }
    expect(upstream).not.toHaveBeenCalled();
  });
  it('takes one signature per request, and no unknown chain or method', async () => {
    expect((await call([sign(operation(0.01)), sign(operation(0.01))])).status).toBe(400);
    expect((await call({ jsonrpc: '2.0', id: 1, method: 'pm_sponsorUserOperation', params: [] })).status).toBe(400);
    expect((await call(sign(operation(0.01), 10), 10)).status).toBe(404);
    expect(upstream).not.toHaveBeenCalled();
  });
  it('lets the free calls around it through untouched', async () => {
    for (const method of ['pm_getPaymasterStubData', 'eth_estimateUserOperationGas', 'eth_sendUserOperation', 'eth_getUserOperationReceipt']) {
      expect((await call({ jsonrpc: '2.0', id: 1, method, params: [] })).status).toBe(200);
    }
    expect(checkRateLimit).not.toHaveBeenCalled();
  });
});
