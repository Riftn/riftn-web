import { describe, it, expect, vi, afterEach } from 'vitest';
import { prepareWalletRelay, isWalletRelayPublishError, waitForWalletSignature } from './wallet-relay';

describe('wallet relay readiness', () => {
  afterEach(() => vi.useRealTimers());
  it('waits for the relay before allowing a wallet request', async () => {
    let finish!: () => void;
    const restartTransport = vi.fn(() => new Promise<void>(resolve => { finish = resolve; }));
    let ready = false;
    const pending = prepareWalletRelay({ signer: { client: { core: { relayer: { connected: true, restartTransport } } } } }).then(() => { ready = true; });
    await Promise.resolve();
    expect(ready).toBe(false);
    finish();
    await pending;
    expect(ready).toBe(true);
  });
  const working = (request: ReturnType<typeof vi.fn>) => ({
    connected: true, request, subscriber: { topics: ['a'] }, handleBatchMessageEvents: vi.fn().mockResolvedValue(undefined),
    restartTransport: vi.fn().mockResolvedValue(undefined),
  });

  it('keeps a socket that answers, and collects what was waiting', async () => {
    const relay = working(vi.fn().mockResolvedValue({ messages: [{ topic: 'a' }] }));
    await prepareWalletRelay({ client: { core: { relayer: relay } } });
    expect(relay.request).toHaveBeenCalledWith({ method: 'irn_batchFetchMessages', params: { topics: ['a'] } });
    expect(relay.handleBatchMessageEvents).toHaveBeenCalledWith([{ topic: 'a' }]);
    expect(relay.restartTransport).not.toHaveBeenCalled();
  });

  it('replaces a socket that says nothing', async () => {
    vi.useFakeTimers();
    const relay = working(vi.fn(() => new Promise(() => {})));
    const ready = prepareWalletRelay({ client: { core: { relayer: relay } } });
    await vi.advanceTimersByTimeAsync(4_000);
    await ready;
    expect(relay.restartTransport).toHaveBeenCalledTimes(1);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('does not touch injected providers', async () => {
    const request = vi.fn();
    await prepareWalletRelay({ request });
    expect(request).not.toHaveBeenCalled();
  });
  it('bounds a hung connection and clears its timer', async () => {
    vi.useFakeTimers();
    const pending = prepareWalletRelay({ client: { core: { relayer: { restartTransport: () => new Promise(() => {}) } } } });
    const check = expect(pending).rejects.toThrow("The wallet took too long to connect");
    await vi.advanceTimersByTimeAsync(15_000);
    await check;
    expect(vi.getTimerCount()).toBe(0);
  });
  it('recognizes WalletConnect publish failures inside a viem error', () => {
    expect(isWalletRelayPublishError({ cause: new Error('Failed to publish payload, please try again. id:1 tag:1108') })).toBe(true);
    expect(isWalletRelayPublishError({ code: 4001, message: 'Failed to publish payload' })).toBe(false);
  });
  it('releases a signature request that never answers', async () => {
    vi.useFakeTimers();
    const request = vi.fn(() => new Promise<string>(() => {}));
    const pending = waitForWalletSignature(request);
    const check = expect(pending).rejects.toThrow("The wallet took too long to answer");
    await vi.advanceTimersByTimeAsync(120_000);
    await check;
    expect(request).toHaveBeenCalledTimes(1);
    expect(vi.getTimerCount()).toBe(0);
  });
  it('preserves a completed signature and removes the deadline', async () => {
    vi.useFakeTimers();
    await expect(waitForWalletSignature(async () => '0xsigned')).resolves.toBe('0xsigned');
    expect(vi.getTimerCount()).toBe(0);
  });
});

it('reconnects when the person comes back from the wallet app, and does not count the time away', async () => {
  vi.useFakeTimers();
  try {
    const relay = { connected: true, restartTransport: vi.fn().mockResolvedValue(undefined) };
    let answer!: (value: string) => void;
    const signed = waitForWalletSignature(() => new Promise<string>(resolve => { answer = resolve; }), { client: { core: { relayer: relay } } }, 1000);
    vi.advanceTimersByTime(900);
    document.dispatchEvent(new Event('visibilitychange'));
    await Promise.resolve();
    expect(relay.restartTransport).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(900);
    answer('0xsigned');
    await expect(signed).resolves.toBe('0xsigned');
    document.dispatchEvent(new Event('visibilitychange'));
    await Promise.resolve();
    expect(relay.restartTransport).toHaveBeenCalledTimes(1);
  } finally { vi.useRealTimers(); }
});
