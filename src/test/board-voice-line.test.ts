import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const token = vi.hoisted(() => vi.fn(async () => ({ data: null, error: { message: 'offline' } })));
vi.mock('@/integrations/supabase/client', () => ({ supabase: { functions: { invoke: token } } }));

import { gameVoice } from '@/lib/game-voice/game-voice';
import { quietOpus } from '@/lib/game-voice/board-line';

class Line {
  static OPEN = 1;
  static all: Line[] = [];
  readyState = 1; sent: { t: string }[] = [];
  onopen?: () => void; onmessage?: (event: { data: string }) => void; onclose?: () => void;
  constructor(readonly url: string) { Line.all.push(this); }
  send(data: string) { this.sent.push(JSON.parse(data)); }
  close() { this.readyState = 3; }
  hear(data: object) { this.onmessage?.({ data: JSON.stringify(data) }); }
}
const room = { ch: 'game-brawl-0A1B2C3D', me: 7, people: [{ uid: 7, name: 'You' }, { uid: 8, name: '@ben' }] };
const agora = () => token.mock.calls.length;
const enter = () => {
  gameVoice.roster(room, true);
  const line = Line.all.at(-1)!;
  line.onopen!();
  return line;
};

beforeEach(() => {
  vi.useFakeTimers(); Line.all = []; token.mockClear();
  vi.stubGlobal('WebSocket', Line); vi.stubGlobal('RTCPeerConnection', class {});
  localStorage.setItem('dehub_token', 'mine');
});
afterEach(() => { gameVoice.roster(null); vi.useRealTimers(); vi.unstubAllGlobals(); localStorage.clear(); });

describe('voice at a two-player board', () => {
  it('stays off Agora while both players are on the line', async () => {
    const line = enter();
    expect(line.url).toBe('wss://voice.riftn.com/game-brawl-0A1B2C3D');
    expect(line.sent[0]).toEqual({ t: 'join', token: 'mine' });
    line.hear({ t: 'in', uid: 7, via: 'cloudflare' });
    line.hear({ t: 'people', people: [{ uid: 8, live: null }] });
    await vi.advanceTimersByTimeAsync(60_000);
    expect(gameVoice.getState().phase).toBe('on');
    expect(agora()).toBe(0);
  });

  it('moves both to Agora when the other player never turns up on the line', async () => {
    const line = enter();
    line.hear({ t: 'in', uid: 7, via: 'cloudflare' });
    line.hear({ t: 'people', people: [] });
    await vi.advanceTimersByTimeAsync(9000);
    expect(agora()).toBe(0);
    await vi.advanceTimersByTimeAsync(1500);
    expect(line.sent.at(-1)).toEqual({ t: 'agora' });
    expect(agora()).toBe(1);
  });

  it('goes to Agora when told to, refused, or unable to connect', async () => {
    enter().hear({ t: 'in', uid: 7, via: 'agora' });
    expect(agora()).toBe(1);
    gameVoice.roster(null);
    enter().hear({ t: 'refused' });
    expect(agora()).toBe(2);
    gameVoice.roster(null);
    gameVoice.roster(room, true);
    await vi.advanceTimersByTimeAsync(10_500);
    expect(agora()).toBe(3);
  });

  it('leaves every other game on Agora, and closes with the page', () => {
    gameVoice.roster(room);
    expect(Line.all).toHaveLength(0);
    expect(agora()).toBe(1);
    gameVoice.roster(null);
    const line = enter();
    gameVoice.roster(null);
    expect(line.readyState).toBe(3);
    expect(gameVoice.getState().phase).toBe('off');
  });

  it('asks Opus to rest between words', () => {
    expect(quietOpus('a=fmtp:111 minptime=10;useinbandfec=1\r\na=mid:0\r\n')).toBe('a=fmtp:111 minptime=10;useinbandfec=1;usedtx=1;maxaveragebitrate=32000\r\na=mid:0\r\n');
  });
});
