import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { LiveCaptionsButton, LiveCaptionsLayer } from '@/components/app/live/LiveCaptions';
import { setCaptionLanguage, setShowCaptions } from '@/lib/stage-captions';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { readLiveCaption, readOffer } from './live-captions';

const wire = vi.hoisted(() => {
  const handlers = new Map<string, Set<(data: unknown) => void>>();
  const sent: Array<[string, Record<string, unknown>]> = [];
  const state = { ok: true, left: 1800, busy: false };
  const socket = {
    connected: true,
    on: (event: string, run: (data: unknown) => void) => { (handlers.get(event) ?? handlers.set(event, new Set()).get(event)!).add(run); },
    off: (event: string, run: (data: unknown) => void) => { handlers.get(event)?.delete(run); },
    emit: (event: string, body: Record<string, unknown>, ack?: (answer: unknown) => void) => { sent.push([event, body]); ack?.(state.ok ? { ok: true, leftSec: state.left, price: { tokens: 400, minutes: 30 }, on: !!body.language && state.left > 0, busy: state.busy } : { ok: false }); },
  };
  const pay = vi.fn(async () => { state.left += 1800; return { leftSec: state.left }; });
  const auth = { walletAddress: '0xviewer' as string | null, openLoginModal: vi.fn() };
  return { handlers, sent, socket, state, pay, auth, over: () => handlers.get('stream.captions.over')?.forEach((run) => run({ streamId: 'a'.repeat(24) })), say: (data: unknown) => handlers.get('stream.captions.line')?.forEach((run) => run(data)) };
});
vi.mock('@/lib/api/dehub/stream-presence', () => ({ acquireStreamSocket: () => ({ socket: wire.socket }), releaseStreamSocket: vi.fn() }));
vi.mock('@/contexts/AuthContext', async () => ({ AuthContext: (await import('react')).createContext(null), useAuth: () => wire.auth }));
vi.mock('@/lib/api/dehub/core', async (original) => ({ ...(await original<object>()), apiCall: wire.pay, ensureFreshToken: async () => 'fresh' }));
vi.mock('@/hooks/use-token-checkout', () => ({ useTokenCheckout: () => ({ on: true, unavailable: false, balance: 1000, short: false }) }));

const LIVE = 'a'.repeat(24);
let delay = 0;
const now = () => delay;
const room = () => render(<QueryClientProvider client={new QueryClient()}><MemoryRouter><LiveCaptionsLayer streamId={LIVE} behind={now} /><LiveCaptionsButton streamId={LIVE} /></MemoryRouter></QueryClientProvider>);
const line = (over = {}) => ({ streamId: LIVE, language: 'tr', id: '1', text: 'Merhaba', final: true, ...over });

it('keeps caption text in the selected language', () => {
  const greetings = { en: 'Hello', es: 'Hola', fr: 'Bonjour', de: 'Hallo', pt: 'Olá', it: 'Ciao',
    ja: 'こんにちは', ko: '안녕하세요', zh: '你好', ar: 'مرحبًا', hi: 'नमस्ते', ru: 'Привет', tr: 'Merhaba', id: 'Halo' };
  for (const [language, text] of Object.entries(greetings)) {
    const raw = { streamId: 'live', language, text, id: '1', final: true };
    expect(readLiveCaption(raw, 'live', language)?.text).toBe(text);
    expect(readLiveCaption(raw, 'live', 'other')).toBeNull();
  }
});

describe('subtitles over a live', () => {
  beforeEach(() => {
    wire.handlers.clear();
    wire.sent.length = 0;
    Object.assign(wire.state, { ok: true, left: 1800, busy: false });
    wire.auth.walletAddress = '0xviewer';
    wire.auth.openLoginModal.mockClear();
    wire.pay.mockClear();
    act(() => { setShowCaptions(false, 'live'); setCaptionLanguage('tr'); });
  });

  it('only takes its own live and language', () => {
    expect(readLiveCaption(line(), LIVE, 'tr')?.text).toBe('Merhaba');
    expect(readLiveCaption(line({ language: 'es' }), LIVE, 'tr')).toBeNull();
    expect(readLiveCaption(line({ streamId: 'b' }), LIVE, 'tr')).toBeNull();
    expect(readLiveCaption(line({ text: ' ' }), LIVE, 'tr')).toBeNull();
  });

  it('offers the button without starting anything, then reads in the viewer\'s language', async () => {
    room();
    const button = await screen.findByRole('button', { name: /subtitles/i });
    expect(wire.sent).toEqual([['stream.captions.join', { streamId: LIVE, pay: true, token: 'fresh' }]]);
    act(() => button.click());
    await waitFor(() => expect(wire.sent.at(-1)).toEqual(['stream.captions.join', { streamId: LIVE, pay: true, token: 'fresh', language: 'tr' }]));
    act(() => wire.say(line()));
    expect(await screen.findByText('Merhaba')).toBeTruthy();
    act(() => button.click());
    expect(screen.queryByText('Merhaba')).toBeNull();
    expect(wire.sent.some(([event]) => event === 'stream.captions.leave')).toBe(true);
  });

  it('does not replace final words with delayed partial words after catching up', async () => {
    room();
    const button = await screen.findByRole('button', { name: /subtitles/i });
    act(() => button.click());
    await waitFor(() => expect(wire.sent.at(-1)?.[1].language).toBe('tr'));
    vi.useFakeTimers();
    try {
      delay = 2;
      wire.say(line({ text: 'Mer', final: false }));
      delay = 0;
      wire.say(line());
      act(() => { vi.advanceTimersByTime(2000); });
      expect(screen.getByText('Merhaba')).toBeTruthy();
      act(() => { vi.advanceTimersByTime(5000); });
      expect(screen.queryByText('Merhaba')).toBeNull();
    } finally {
      delay = 0;
      vi.useRealTimers();
    }
  });

  it('draws no button for a live that cannot be subtitled', async () => {
    wire.state.ok = false;
    room();
    await waitFor(() => expect(wire.sent).toHaveLength(1));
    expect(screen.queryByRole('button')).toBeNull();
  });

  it('asks for the payment first, with the price on the button, and starts once paid', async () => {
    wire.state.left = 0;
    room();
    fireEvent.click(await screen.findByRole('button', { name: /subtitles/i }));
    const pay = await screen.findByRole('button', { name: /payTokens|400/ });
    expect(wire.sent.every(([, body]) => !body.language)).toBe(true);
    fireEvent.click(pay);
    await waitFor(() => expect(wire.pay).toHaveBeenCalledTimes(1));
    expect(wire.pay).toHaveBeenCalledWith('/api/live-captions/pay', expect.objectContaining({ body: { streamId: LIVE, tokens: 400, key: expect.any(String) } }));
    await waitFor(() => expect(wire.sent.at(-1)).toEqual(['stream.captions.join', { streamId: LIVE, pay: true, token: 'fresh', language: 'tr' }]));
  });

  it('sends the same key again when the payment got no answer', async () => {
    wire.state.left = 0;
    wire.pay.mockRejectedValueOnce(new Error('offline'));
    room();
    fireEvent.click(await screen.findByRole('button', { name: /subtitles/i }));
    fireEvent.click(await screen.findByRole('button', { name: /payTokens|400/ }));
    await waitFor(() => expect(screen.getByRole('button', { name: /payTokens|400/ })).toBeEnabled());
    fireEvent.click(screen.getByRole('button', { name: /payTokens|400/ }));
    await waitFor(() => expect(wire.pay).toHaveBeenCalledTimes(2));
    const [first, second] = wire.pay.mock.calls as unknown as Array<[string, { body: { key: string } }]>;
    expect(second[1].body.key).toBe(first[1].body.key);
  });

  it('goes off when the paid time is used up, and never starts for someone signed out', async () => {
    act(() => setShowCaptions(true, 'live'));
    const { unmount } = room();
    const button = await screen.findByRole('button', { name: /subtitles/i });
    await waitFor(() => expect(button).toHaveAttribute('aria-pressed', 'true'));
    act(() => wire.over());
    expect(button).toHaveAttribute('aria-pressed', 'false');
    unmount();
    wire.auth.walletAddress = null;
    wire.state.left = 0;
    room();
    fireEvent.click(await screen.findByRole('button', { name: /subtitles/i }));
    expect(wire.auth.openLoginModal).toHaveBeenCalled();
    expect(wire.pay).not.toHaveBeenCalled();
  });

  it('asks nobody to pay when every place is taken, or when the server has no price', async () => {
    Object.assign(wire.state, { left: 0, busy: true });
    room();
    fireEvent.click(await screen.findByRole('button', { name: /subtitles/i }));
    expect(screen.queryByRole('button', { name: /payTokens|400/ })).toBeNull();
    expect(readOffer({ ok: true })).toBeNull();
  });
});
