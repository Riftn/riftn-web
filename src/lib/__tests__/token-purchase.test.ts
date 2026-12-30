import { beforeEach, describe, expect, it, vi } from 'vitest';

const pay = vi.fn();
const rpc = vi.fn();
vi.mock('@/lib/api/dehub/app-tokens', async (real) => ({ ...(await real<object>()), payTokenEntry: (i: unknown) => pay(i) }));
vi.mock('@/integrations/supabase/client', () => ({ supabase: { rpc: (...a: unknown[]) => rpc(...a) } }));
vi.mock('@/lib/supabase-wallet-client', () => ({ withWalletHeader: (q: unknown) => q }));

import { buyWithTokens } from '@/lib/token-purchase';
import { enterWithTokens } from '@/lib/token-entry';

const now = async () => {};
const refusal = (httpStatus: number) => Object.assign(new Error('no'), { httpStatus });

describe('buying from the Tokens balance', () => {
  it('sends a lost request again with the same key, and stops when it is done', async () => {
    const send = vi.fn()
      .mockRejectedValueOnce(new TypeError('Failed to fetch'))
      .mockRejectedValueOnce(refusal(502))
      .mockResolvedValueOnce({ pending: true })
      .mockResolvedValueOnce({ pending: false, username: 'a' });
    await expect(buyWithTokens('one', send, now)).resolves.toMatchObject({ username: 'a' });
    expect(new Set(send.mock.calls.map(([key]) => key)).size).toBe(1);
  });

  it('keeps one key until an explicit settlement across incomplete replies and timeouts', async () => {
    const send = vi.fn().mockResolvedValueOnce({}).mockRejectedValueOnce(refusal(408))
      .mockRejectedValueOnce(refusal(425)).mockResolvedValueOnce({ pending: false });
    await expect(buyWithTokens('uncertain', send, now)).resolves.toEqual({ pending: false });
    expect(send).toHaveBeenCalledTimes(4);
    expect(new Set(send.mock.calls.map(([key]) => key)).size).toBe(1);
  });

  it('stops at a rate limit and retains the original payment key', async () => {
    const send = vi.fn().mockRejectedValueOnce(refusal(429)).mockResolvedValue({ pending: false });
    await expect(buyWithTokens('limited', send, now)).rejects.toThrow('no');
    expect(send).toHaveBeenCalledTimes(1);
    await buyWithTokens('limited', send, now);
    expect(send.mock.calls[0][0]).toBe(send.mock.calls[1][0]);
  });

  it('a clear no is final, and the next try is a new purchase', async () => {
    const send = vi.fn().mockRejectedValue(refusal(402));
    await expect(buyWithTokens('two', send, now)).rejects.toThrow('no');
    await expect(buyWithTokens('two', send, now)).rejects.toThrow('no');
    expect(send).toHaveBeenCalledTimes(2);
    expect(send.mock.calls[0][0]).not.toBe(send.mock.calls[1][0]);
  });

  it('keeps the key when it gives up waiting, so trying again cannot buy twice', async () => {
    const send = vi.fn().mockResolvedValue({ pending: true });
    await expect(buyWithTokens('three', send, now)).rejects.toThrow();
    send.mockResolvedValue({ pending: false });
    await buyWithTokens('three', send, now);
    expect(new Set(send.mock.calls.map(([key]) => key)).size).toBe(1);
  });
});

describe('paying to get in', () => {
  beforeEach(() => { pay.mockReset().mockResolvedValue({ ok: true }); rpc.mockReset(); });
  const input = { kind: 'community' as const, id: 'c1', price: 250, walletAddress: '0xabc' };

  it('pays the shown price once and waits until the database has seen it', async () => {
    rpc.mockResolvedValueOnce({ data: { status: 'pending' }, error: null })
      .mockResolvedValueOnce({ data: null, error: { message: 'blip' } })
      .mockResolvedValueOnce({ data: { status: 'none' }, error: null })
      .mockResolvedValue({ data: { status: 'paid' }, error: null });
    await enterWithTokens(input, now);
    expect(pay).toHaveBeenCalledTimes(1);
    expect(pay).toHaveBeenCalledWith({ kind: 'community', id: 'c1', expected: '250' });
    expect(rpc).toHaveBeenCalledTimes(4);
  });

  it('never asks the database when the payment was refused', async () => {
    pay.mockRejectedValue(refusal(402));
    await expect(enterWithTokens(input, now)).rejects.toThrow('no');
    expect(rpc).not.toHaveBeenCalled();
  });
});
