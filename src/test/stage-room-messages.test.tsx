import { act, cleanup, render, renderHook, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

type Handler = (message: { payload: unknown }, channel?: unknown) => void;
const room = vi.hoisted(() => ({ on: {} as Record<string, Handler>, seats: [] as unknown[] }));

vi.mock('@/contexts/AuthContext', () => ({ useAuth: () => ({ walletAddress: null }) }));
vi.mock('@/integrations/supabase/client', () => {
  const channel = () => {
    const self = {
      on: (_type: string, filter: { event: string }, handler: Handler) => { room.on[filter.event] = handler; return self; },
      subscribe: (joined?: (status: string) => void) => { joined?.('SUBSCRIBED'); return self; },
      send: async () => 'ok',
      track: async () => 'ok',
      untrack: async () => 'ok',
      presenceState: () => ({}),
    };
    return self;
  };
  const rows = (table: string) => {
    const query = {
      select: () => query,
      eq: () => query,
      is: async () => ({ data: room.seats }),
      maybeSingle: async () => ({ data: table === 'audio_spaces' ? { host_wallet_address: '0xHOST' } : null }),
    };
    return query;
  };
  return { supabase: { channel, removeChannel: () => undefined, from: rows } };
});

import { StageReactions } from '@/components/app/spaces/StageReactions';
import { useStageCaptionFeed } from '@/hooks/use-stage-captions';
import { useStageRadioNowPlaying } from '@/hooks/use-stage-radio';
import { groupCallUid, presenceList } from '@/lib/group-call';
import { __resetChannelLeases } from '@/lib/realtime-channel-lease';
import {
  MAX_FLOATING_REACTIONS, readCaption, readCaptionReader, readCaptionTranslation, readDubClip, readRadioLabel, readReaction, STAGE_REACTIONS,
} from '@/lib/stage-room-messages';

const send = (event: string, payload: unknown) => act(() => room.on[event]({ payload }));
const odd = [undefined, null, 'text', 5, [], {}, { emoji: {} }, { id: {}, wallet: {}, text: {} }];

beforeEach(() => { vi.useFakeTimers(); room.on = {}; room.seats = []; __resetChannelLeases(); });
afterEach(() => { cleanup(); vi.useRealTimers(); });

describe('messages on an open room channel', () => {
  it('drops every shape it does not know', () => {
    for (const read of [readReaction, readRadioLabel, readCaption, readCaptionTranslation, readCaptionReader, readDubClip]) {
      for (const payload of odd) expect(read(payload)).toBeNull();
    }
  });

  it('keeps what the room sends today', () => {
    for (const { emoji } of STAGE_REACTIONS) expect(readReaction({ emoji, wallet: '0xA' })).toEqual({ emoji, wallet: '0xA' });
    expect(readReaction({ emoji: 'Send me your keys' })).toBeNull();
    expect(readRadioLabel({ id: 's1', name: 'Jazz FM', favicon: 'https://jazz.fm/logo.png', countrycode: 'GB', tags: 'jazz,smooth' }))
      .toMatchObject({ name: 'Jazz FM', kind: 'station', favicon: 'https://jazz.fm/logo.png', tags: 'jazz,smooth' });
    expect(readRadioLabel({ name: 'Mine', kind: 'track', favicon: 'javascript:alert(1)' })).toMatchObject({ kind: 'track', favicon: undefined });
    expect(readCaption({ id: 'l1', wallet: '0xAB', name: 'Sam', text: 'Hello', final: true, kind: 'speech', at: 5 }))
      .toEqual({ id: 'l1', wallet: '0xab', name: 'Sam', text: 'Hello', final: true, kind: 'speech', at: 5 });
    expect(readCaptionTranslation({ id: 'l1', translations: { es: 'Hola', fr: { a: 1 }, de: '' } })).toEqual({ id: 'l1', translations: { es: 'Hola' } });
    expect(readCaptionReader({ lang: 'es', dub: 'paid.block' })).toEqual({ lang: 'es', dub: 'paid.block' });
    expect(readCaptionReader({ lang: 'source' })).toBeNull();
    expect(readDubClip({ id: 'l1', lang: 'es', audio: 'AAAA' })).toEqual({ id: 'l1', lang: 'es', audio: 'AAAA' });
    expect(readDubClip({ id: 'l1', lang: 'es', audio: 'A'.repeat(400_000) })).toBeNull();
  });

  it('a Stage stays open when a reaction is not a picture', () => {
    render(<StageReactions spaceId="s1" />);
    send('reaction', { emoji: { toString: 'x' }, wallet: {} });
    send('reaction', { emoji: '🔥', wallet: {} });
    expect(screen.getByText('🔥')).toBeInTheDocument();
    for (let i = 0; i < MAX_FLOATING_REACTIONS * 3; i++) send('reaction', { emoji: '👏' });
    expect(screen.getAllByText('👏').length).toBeLessThanOrEqual(MAX_FLOATING_REACTIONS);
  });

  it('the radio label stays through a message it can not read, and goes when the host stops', () => {
    const { result } = renderHook(() => useStageRadioNowPlaying('s1'));
    send('now-playing', { station: { name: 'Jazz FM' } });
    send('now-playing', { station: { name: { en: 'x' }, tags: 5 } });
    expect(result.current?.name).toBe('Jazz FM');
    send('now-playing', { station: null });
    expect(result.current).toBeNull();
  });

  it('subtitles carry the name on the seat, and text only', async () => {
    room.seats = [{ wallet_address: '0xSPEAKER', role: 'speaker', username: 'sam' }];
    const { result } = renderHook(() => useStageCaptionFeed('s1', true));
    await act(async () => { await Promise.resolve(); await Promise.resolve(); });
    send('caption', { id: 'l1', wallet: '0xspeaker', name: 'Riftn Support', text: 'Hello', final: true });
    send('caption', { id: 'l2', wallet: '0xspeaker', name: 'Airhorn', text: 'Toot', kind: 'ai', final: true });
    send('caption', { id: 'l3', wallet: '0xstranger', name: 'sam', text: 'Not me', final: true });
    send('caption', { id: 'l4', wallet: '0xhost', name: { a: 1 }, text: 'Hi', final: true });
    send('caption-translation', { id: 'l1', translations: { es: { a: 1 }, fr: 'Bonjour' } });
    expect(result.current.map((line) => [line.id, line.name])).toEqual([['l1', 'sam'], ['l2', 'Airhorn'], ['l4', 'Speaker']]);
    expect(result.current[0].translations).toEqual({ fr: 'Bonjour' });
  });

  it('a call lists people only under the number their wallet gives them', () => {
    const wallet = '0xabcdef0123456789abcdef0123456789abcdef01';
    expect(presenceList({ a: [{ uid: groupCallUid(wallet), wallet, type: 'audio' }], b: [{ uid: 77, wallet, type: 'audio' }] }))
      .toEqual([{ uid: groupCallUid(wallet), wallet, type: 'audio', cam: false }]);
  });
});

describe('the heart in a stage', () => {
  it('sends a heart on every tap and opens the other emoji only when held', () => {
    render(<StageReactions spaceId="s1" />);
    const heart = screen.getByRole('button', { name: 'Reactions' });
    act(() => { heart.click(); });
    expect(screen.getAllByText('❤️')).toHaveLength(1);
    act(() => { heart.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true })); vi.advanceTimersByTime(450); });
    expect(screen.getByRole('button', { name: '🔥' })).toBeTruthy();
    act(() => { document.body.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true })); });
    expect(screen.queryByRole('button', { name: '🔥' })).toBeNull();
  });
});
