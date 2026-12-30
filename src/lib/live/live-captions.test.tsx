import { act, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { LiveCaptionsButton, LiveCaptionsLayer } from '@/components/app/live/LiveCaptions';
import { setCaptionLanguage, setShowCaptions } from '@/lib/stage-captions';
import { readLiveCaption } from './live-captions';

const wire = vi.hoisted(() => {
  const handlers = new Map<string, Set<(data: unknown) => void>>();
  const sent: Array<[string, Record<string, unknown>]> = [];
  const state = { ok: true };
  const socket = {
    connected: true,
    on: (event: string, run: (data: unknown) => void) => { (handlers.get(event) ?? handlers.set(event, new Set()).get(event)!).add(run); },
    off: (event: string, run: (data: unknown) => void) => { handlers.get(event)?.delete(run); },
    emit: (event: string, body: Record<string, unknown>, ack?: (answer: unknown) => void) => { sent.push([event, body]); ack?.({ ok: state.ok }); },
  };
  return { handlers, sent, socket, state, say: (data: unknown) => handlers.get('stream.captions.line')?.forEach((run) => run(data)) };
});
vi.mock('@/lib/api/dehub/stream-presence', () => ({ acquireStreamSocket: () => ({ socket: wire.socket }), releaseStreamSocket: vi.fn() }));

const LIVE = 'a'.repeat(24);
const now = () => 0;
const room = () => render(<><LiveCaptionsLayer streamId={LIVE} behind={now} /><LiveCaptionsButton streamId={LIVE} /></>);
const line = (over = {}) => ({ streamId: LIVE, language: 'tr', id: '1', text: 'Merhaba', final: true, ...over });

describe('subtitles over a live', () => {
  beforeEach(() => {
    wire.handlers.clear();
    wire.sent.length = 0;
    wire.state.ok = true;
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
    expect(wire.sent).toEqual([['stream.captions.join', { streamId: LIVE }]]);
    act(() => button.click());
    await waitFor(() => expect(wire.sent.at(-1)).toEqual(['stream.captions.join', { streamId: LIVE, language: 'tr' }]));
    act(() => wire.say(line()));
    expect(await screen.findByText('Merhaba')).toBeTruthy();
    act(() => button.click());
    expect(screen.queryByText('Merhaba')).toBeNull();
    expect(wire.sent.some(([event]) => event === 'stream.captions.leave')).toBe(true);
  });

  it('draws no button for a live that cannot be subtitled', async () => {
    wire.state.ok = false;
    room();
    await waitFor(() => expect(wire.sent).toHaveLength(1));
    expect(screen.queryByRole('button')).toBeNull();
  });
});
