import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { renderHook } from '@testing-library/react';

const wire = vi.hoisted(() => ({ on: new Map<string, (data?: unknown) => void>(), asked: [] as unknown[], closed: 0, answers: [] as unknown[] }));
vi.mock('socket.io-client', () => ({
  io: () => ({
    connected: true,
    on: (event: string, hear: (data?: unknown) => void) => wire.on.set(event, hear),
    timeout: () => ({ emitWithAck: async (...said: unknown[]) => { wire.asked.push(said); return wire.answers.shift() ?? { ok: true }; } }),
    disconnect: () => { wire.closed++; },
  }),
}));
const token = vi.hoisted(() => vi.fn(async () => ({ data: null, error: { message: 'offline' } })));
vi.mock('@/integrations/supabase/client', () => ({ supabase: { functions: { invoke: token } } }));

import { VoiceMic } from '@/components/app/arcade/VoiceMic';
import { gameVoice } from '@/lib/game-voice/game-voice';
import { useBoardVoice } from '@/lib/game-voice/use-board-voice';
import { setKidsModeLocked } from '@/lib/kids-mode-lock';

const room = { ch: 'game-brawl-0A1B2C3D', me: 7, people: [{ uid: 7, name: 'You' }, { uid: 8, name: '@ben' }] };

beforeEach(() => { wire.on.clear(); wire.asked = []; wire.answers = []; wire.closed = 0; token.mockClear(); localStorage.setItem('dehub_token', 'mine'); });
afterEach(() => { cleanup(); setKidsModeLocked(false); gameVoice.lend(''); gameVoice.roster(null); localStorage.clear(); });

describe('voice in games', () => {
  it('seats both players of a live board, and leaves with the page', async () => {
    const { unmount } = renderHook(() => useBoardVoice('m-1'));
    await waitFor(() => expect(wire.on.has('connect')).toBe(true));
    wire.on.get('connect')!();
    expect(wire.asked).toEqual([['sit', { match: 'm-1' }]]);
    wire.on.get('voice')!(room);
    expect(gameVoice.getState().people.map(({ name }) => name)).toEqual(['@ben']);
    unmount();
    expect(wire.closed).toBe(1);
    expect(gameVoice.getState().phase).toBe('off');
  });

  it('is silent in Kids Mode, and stops when Kids Mode comes on', () => {
    gameVoice.roster(room);
    expect(gameVoice.getState().phase).toBe('connecting');
    setKidsModeLocked(true);
    expect(gameVoice.getState().phase).toBe('off');
    gameVoice.roster(room);
    expect(gameVoice.getState().phase).toBe('off');
    expect(token).toHaveBeenCalledTimes(1);
  });

  it('talks as the account the app lends when the page has none', async () => {
    localStorage.clear();
    gameVoice.lend('lent');
    gameVoice.roster(room);
    await waitFor(() => expect(token).toHaveBeenCalledTimes(1));
    expect(token).toHaveBeenCalledWith('agora-token', expect.objectContaining({ headers: { 'x-dehub-token': 'lent' } }));
  });

  it('shows the mic only in a room with voice', () => {
    const { rerender } = render(<VoiceMic className="x" />);
    expect(screen.queryByRole('button')).toBeNull();
    gameVoice.roster(room);
    rerender(<VoiceMic className="x" />);
    expect(screen.getByRole('button').getAttribute('aria-pressed')).toBe('false');
  });

  it.each([false, true])('keeps the Square mic usable when playback needs a tap (live=%s)', live => {
    const state = { ...gameVoice.getState(), phase: 'on' as const, live, needsTap: true };
    const read = vi.spyOn(gameVoice, 'getState').mockReturnValue(state);
    const hear = vi.spyOn(gameVoice, 'resume').mockImplementation(() => undefined);
    const talk = vi.spyOn(gameVoice, 'toggleMic').mockResolvedValue(undefined);
    try {
      render(<VoiceMic className="square-icon" dedicated />);
      expect(talk).not.toHaveBeenCalled();
      fireEvent.click(screen.getByRole('button'));
      expect(talk).toHaveBeenCalledTimes(1);
      expect(hear).toHaveBeenCalledTimes(live ? 0 : 1);
    } finally {
      [read, hear, talk].forEach(spy => spy.mockRestore());
    }
  });

  it('a tap to hear never opens the microphone', () => {
    const state = { ...gameVoice.getState(), phase: 'on' as const, needsTap: true };
    const read = vi.spyOn(gameVoice, 'getState').mockReturnValue(state);
    const hear = vi.spyOn(gameVoice, 'resume').mockImplementation(() => undefined);
    const talk = vi.spyOn(gameVoice, 'toggleMic').mockResolvedValue(undefined);
    render(<VoiceMic className="x" />);
    fireEvent.click(screen.getByRole('button'));
    expect(hear).toHaveBeenCalledTimes(1);
    expect(talk).not.toHaveBeenCalled();
    [read, hear, talk].forEach(spy => spy.mockRestore());
  });
});
