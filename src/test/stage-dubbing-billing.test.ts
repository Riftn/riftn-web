import { act, renderHook, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { getDubToken, setDubLanguage, setDubToken } from '@/lib/stage-dub';
import { useStageDubbing } from '@/hooks/use-stage-dubbing';

const { invoke, payRiftn, toast } = vi.hoisted(() => ({
  invoke: vi.fn(),
  payRiftn: vi.fn(),
  toast: { error: vi.fn(), info: vi.fn(), warning: vi.fn(), success: vi.fn() },
}));
vi.mock('react-i18next', () => {
  const t = (key: string, o?: { defaultValue?: string }) => o?.defaultValue ?? key;
  return { useTranslation: () => ({ t }) };
});
vi.mock('i18next', () => ({ default: { t: (key: string) => key } }));
vi.mock('@/i18n/copy', () => ({ translateCopy: (_k: string, o: { defaultValue: string }) => o.defaultValue }));
vi.mock('sonner', () => ({ toast }));
vi.mock('@/integrations/supabase/client', () => ({ supabase: { functions: { invoke } } }));
vi.mock('@/lib/api/dehub/core', () => ({ ensureFreshToken: async () => 'token' }));
vi.mock('@/lib/api/dehub/app-tokens', () => ({ getMyAppTokens: async () => ({ balance: '50000' }) }));
vi.mock('@/lib/riftn-pay', () => ({ payRiftn, toastTokensShort: () => false, TokensShortError: class extends Error {} }));
vi.mock('@/contexts/StageContext', () => ({ useOptionalStage: () => null }));
vi.mock('@/lib/stage-captions', () => ({ stageCaptionChannel: (id: string) => id }));
vi.mock('@/lib/realtime-channel-lease', () => ({ leaseChannel: () => ({ release: () => {} }) }));

type Tab = { minutes: number; settled: boolean };
let tabs: Record<string, Tab>;
let refusal: unknown;
const refuse = (body: unknown) => ({ data: null, error: Object.assign(new Error('Edge Function returned a non-2xx status code'), { context: new Response(JSON.stringify(body), { status: 409 }) }) });

beforeEach(() => {
  vi.clearAllMocks();
  tabs = {};
  refusal = null;
  invoke.mockImplementation(async (_fn: string, { body }: { body: { action: string; spaceId: string } }) => {
    const tab = tabs[body.spaceId];
    if (body.action === 'quote') return { data: { pricePerMinuteDhb: 111, minimumDhb: 1110, tokensReady: true }, error: null };
    if (body.action === 'bill') {
      const minutes = tab && !tab.settled ? tab.minutes : 0;
      return { data: { minutes, owedDhb: minutes * 111, tokensReady: true, settled: !!tab?.settled }, error: null };
    }
    if (body.action === 'start') {
      if (refusal) return refuse(refusal);
      tabs[body.spaceId] = tab ? { ...tab, minutes: tab.minutes + 1 } : { minutes: 0, settled: false };
      return { data: { token: 'pass', minutes: tabs[body.spaceId].minutes, pricePerMinuteDhb: 111 }, error: null };
    }
    if (body.action === 'tick') {
      tab.minutes += 1;
      return { data: { token: 'pass', minutes: tab.minutes, owedDhb: tab.minutes * 111 }, error: null };
    }
    return { data: null, error: null };
  });
});
afterEach(() => { vi.useRealTimers(); act(() => { setDubLanguage(null); setDubToken(null); }); });

async function listen(reading: string | null = 'tr') {
  const view = renderHook(({ read }) => useStageDubbing('here', '0xabc', () => {}, read), { initialProps: { read: reading } });
  await waitFor(() => expect(view.result.current.quote).not.toBeNull());
  return view;
}

describe('paying to hear a stage', () => {
  it.each([['another subtitle language', 'es'], ['no subtitles', null]])('stops counting minutes on %s', async (_name, next) => {
    const view = await listen();
    vi.useFakeTimers();
    await act(() => view.result.current.start('tr'));
    await act(() => vi.advanceTimersByTimeAsync(60_000));
    expect(view.result.current).toMatchObject({ language: 'tr', minutes: 1 });

    view.rerender({ read: next });
    await act(() => vi.advanceTimersByTimeAsync(300_000));
    expect(tabs.here.minutes).toBe(1);
    expect(getDubToken()).toBeNull();
    expect(view.result.current).toMatchObject({ language: null, bill: { minutes: 1, owedDhb: 111 } });
  });

  it('shows the unpaid bill of the other stage that blocks a start', async () => {
    tabs.other = { minutes: 3, settled: false };
    refusal = { error: 'Pay for your last dubbing session first.', code: 'UNSETTLED', unsettled: [{ space_id: 'other' }] };
    const view = await listen();
    await act(() => view.result.current.start('tr'));
    expect(view.result.current.bill).toMatchObject({ spaceId: 'other', owedDhb: 333 });
    expect(toast.error).not.toHaveBeenCalled();
  });

  it('says why when a start is refused', async () => {
    refusal = { error: 'You are not on this call.' };
    const view = await listen();
    await act(() => view.result.current.start('tr'));
    expect(toast.error).toHaveBeenCalledWith('You are not on this call.');
  });

  it('counts the minute a second start costs', async () => {
    tabs.here = { minutes: 2, settled: false };
    const view = await listen();
    await act(() => view.result.current.start('tr'));
    expect(view.result.current.minutes).toBe(3);
  });

  it('sends no Tokens for a bill the server can no longer find', async () => {
    tabs.here = { minutes: 2, settled: false };
    const view = await listen();
    await waitFor(() => expect(view.result.current.bill).not.toBeNull());
    delete tabs.here;
    await act(() => view.result.current.settle());
    expect(payRiftn).not.toHaveBeenCalled();
    expect(toast.error).toHaveBeenCalled();
  });
});
