/**
 * Voice chat in everything people play together (Riftoff, Street Slayer co-op,
 * Chartopia's floor, HQ, the town hall square, Crownfall's online board).
 * Kids Mode has none.
 *
 * The game server says who is in the room (`voice`: an Agora channel, your
 * uid, everyone's uid and name) and how loud each of them should be for you
 * (`vol`: full in a lobby, by distance in the world, enemies included). This
 * file does the rest: it joins the room's Agora channel, plays everyone at the
 * volume the server set, and sends your mic when you turn it on or hold it.
 *
 * Listening starts on its own once you are in a room; the mic is off until you
 * ask for it, so nobody is put on air by walking into a lobby.
 *
 * A two-player board tries Cloudflare first (board-line.ts), which costs a
 * fraction as much, and moves to Agora when either side cannot get through.
 *
 * One controller per page. The room feed arrives from wherever the game's
 * socket lives (this page for Riftoff and Street Slayer, the Chartopia frame
 * for Chartopia) through `gameVoice.roster()` / `gameVoice.volumes()`.
 */
import type { IAgoraRTCClient, IAgoraRTCRemoteUser } from 'agora-rtc-sdk-ng';
import { supabase } from '@/integrations/supabase/client';
import { getAuthToken } from '@/lib/api/dehub/core';
import { isKidsModeLocked, onKidsModeChange } from '@/lib/kids-mode-lock';
import { openBoardLine, type BoardLine, type Microphone, type Sound } from './board-line';

export interface VoiceRoster {
  ch: string | null;
  me?: number;
  people?: { uid: number; name: string; id?: string }[];
  /** Signed out: voice needs an account. */
  guest?: boolean;
}

export interface VoiceVolumes {
  m: 'all' | 'near';
  g: Record<string, number>;
}

export type VoicePhase =
  /** Not in a room with voice. */
  | 'off'
  /** In a room, signed out. */
  | 'guest'
  | 'connecting'
  | 'on'
  /** The token service does not know game rooms yet (it is deployed separately). */
  | 'soon'
  | 'failed';

export interface VoicePerson {
  uid: number;
  name: string;
  /** In the voice channel right now (not only in the room). */
  here: boolean;
  speaking: boolean;
  /** How loud the server says they are for you, 0..1. */
  gain: number;
  muted: boolean;
}

export interface VoiceState {
  phase: VoicePhase;
  mode: 'all' | 'near';
  /** Mic open (toggle) or held. */
  live: boolean;
  /** Mic open by toggle, as opposed to held for push-to-talk. */
  open: boolean;
  speaking: boolean;
  micBlocked: boolean;
  /** The browser stopped playback until the next tap. */
  needsTap: boolean;
  people: VoicePerson[];
}

const SPEAKING_LEVEL = 0.06;
const POLL_MS = 160;
const MUTES_KEY = 'riftn.gameVoice.muted.v1';

function readMutes(): Set<number> {
  try {
    const raw = JSON.parse(localStorage.getItem(MUTES_KEY) || '[]');
    return new Set(Array.isArray(raw) ? raw.filter((n) => Number.isFinite(n)).slice(-200) : []);
  } catch {
    return new Set();
  }
}

class GameVoice {
  private state: VoiceState = {
    phase: 'off',
    mode: 'all',
    live: false,
    open: false,
    speaking: false,
    micBlocked: false,
    needsTap: false,
    people: [],
  };
  private readonly listeners = new Set<() => void>();
  private ch: string | null = null;
  private me = 0;
  private names = new Map<number, string>();
  private gains = new Map<number, number>();
  private mutes = readMutes();
  private client: IAgoraRTCClient | null = null;
  private line: BoardLine | null = null;
  /** The line has handed over to Agora. It is kept so that the other player is told too. */
  private handedOver = false;
  private mic: Microphone | null = null;
  private remotes = new Map<number, { audioTrack?: Sound }>();
  private speaking = new Set<number>();
  private poll: number | null = null;
  private retry: number | null = null;
  /** Bumped on every join/leave, so a slow join can tell it was overtaken. */
  private gen = 0;
  private holding = false;
  /** The sign-in the app handed to a page inside it, which has none of its own. */
  private lent = '';

  constructor() {
    onKidsModeChange((locked) => {
      if (locked) this.roster(null);
    });
  }

  /** Inside the app: the account to talk as. */
  lend(token: string) {
    this.lent = token;
  }

  // ---------------------------------------------------------------- store

  subscribe = (fn: () => void) => {
    this.listeners.add(fn);
    return () => {
      this.listeners.delete(fn);
    };
  };

  getState = () => this.state;

  private set(patch: Partial<VoiceState>) {
    this.state = { ...this.state, ...patch };
    for (const fn of this.listeners) fn();
  }

  private paintPeople() {
    const people: VoicePerson[] = [];
    for (const [uid, name] of this.names) {
      if (uid === this.me) continue;
      people.push({
        uid,
        name,
        here: this.remotes.has(uid),
        speaking: this.speaking.has(uid),
        gain: this.gains.get(uid) ?? 1,
        muted: this.mutes.has(uid),
      });
    }
    this.set({ people });
  }

  // ---------------------------------------------------------------- feed

  /** Who is in the room. `null` when the page left the room. */
  roster(r: VoiceRoster | null, board = false) {
    if (!r || (!r.ch && !r.guest) || isKidsModeLocked()) {
      this.leave();
      this.names.clear();
      // Out of the room: the next one starts with the mic off again.
      this.set({ phase: 'off', people: [], open: false });
      return;
    }
    if (r.guest || !r.ch) {
      this.leave();
      this.names.clear();
      this.set({ phase: 'guest', people: [] });
      return;
    }
    this.names = new Map((r.people || []).map((p) => [p.uid, String(p.name || '').slice(0, 32)]));
    const moved = r.ch !== this.ch || (r.me ?? 0) !== this.me;
    if (moved) {
      this.leave();
      this.ch = r.ch;
      this.me = r.me ?? 0;
      if (board) this.joinBoard();
      else void this.join();
    }
    this.line?.expect([...this.names.keys()].filter((uid) => uid !== this.me));
    this.paintPeople();
  }

  /** How loud each voice is for this player. */
  volumes(v: VoiceVolumes | null) {
    if (!v || typeof v !== 'object') return;
    const g = v.g && typeof v.g === 'object' ? v.g : {};
    for (const [k, n] of Object.entries(g)) {
      const uid = Number(k);
      const gain = Math.max(0, Math.min(1, Number(n)));
      if (Number.isFinite(uid) && Number.isFinite(gain)) this.gains.set(uid, gain);
    }
    for (const uid of this.remotes.keys()) this.applyVolume(uid);
    const mode = v.m === 'near' ? 'near' : 'all';
    if (mode !== this.state.mode) this.set({ mode });
    this.paintPeople();
  }

  // ---------------------------------------------------------------- channel

  /** A board's line. The token is the same one Agora's channel is asked for with. */
  private joinBoard() {
    const ch = this.ch;
    const token = getAuthToken() || this.lent;
    if (!ch || !token || typeof RTCPeerConnection === 'undefined' || typeof WebSocket === 'undefined') {
      void this.join();
      return;
    }
    const gen = ++this.gen;
    const mine = () => gen === this.gen && !this.handedOver;
    this.handedOver = false;
    this.set({ phase: 'connecting' });
    this.line = openBoardLine(ch, token, {
      ready: () => {
        if (!mine() || this.state.phase === 'on') return;
        this.set({ phase: 'on' });
        this.startPoll();
        if (this.state.open) void this.openMic(true);
      },
      voice: (uid, sound) => {
        if (!mine()) return;
        if (sound) {
          this.remotes.set(uid, { audioTrack: sound });
          this.applyVolume(uid);
          sound.play();
        } else {
          this.remotes.delete(uid);
          this.speaking.delete(uid);
        }
        this.paintPeople();
      },
      held: () => { if (mine()) this.set({ needsTap: true }); },
      replaced: () => { if (mine()) this.set({ phase: 'failed' }); },
      agora: () => {
        if (!mine()) return;
        this.handedOver = true;
        this.mic?.close();
        this.mic = null;
        this.set({ live: false, speaking: false, needsTap: false });
        void this.join();
      },
    });
  }

  private async join() {
    const gen = ++this.gen;
    const ch = this.ch;
    if (!ch) return;
    this.set({ phase: 'connecting' });
    try {
      const token = getAuthToken() || this.lent;
      const wallet = (() => {
        try {
          return (localStorage.getItem('dehub_wallet') || '').toLowerCase();
        } catch {
          return '';
        }
      })();
      if (!token) {
        this.set({ phase: 'guest' });
        return;
      }
      const { data, error } = await supabase.functions.invoke('agora-token', {
        body: { channelName: ch, role: 'publisher', uid: this.me },
        headers: { 'x-dehub-token': token, ...(wallet ? { 'x-wallet-address': wallet } : {}) },
      });
      if (gen !== this.gen) return;
      if (error || data?.error || !data?.token || !data?.appId) {
        const message = String(data?.error || (error as { message?: string } | null)?.message || '');
        // The token service that predates game rooms answers every game channel
        // with a flat "not entitled". Wait for it calmly and try again later.
        const status = (error as { context?: { status?: number } } | null)?.context?.status;
        const old = /not entitled/i.test(message) || status === 403;
        this.set({ phase: old ? 'soon' : 'failed' });
        this.scheduleRetry(old ? 120_000 : 20_000);
        return;
      }
      const AgoraRTC = (await import('agora-rtc-sdk-ng')).default;
      if (gen !== this.gen) return;
      AgoraRTC.setLogLevel(3);
      AgoraRTC.onAutoplayFailed = () => this.set({ needsTap: true });
      const client = AgoraRTC.createClient({ mode: 'rtc', codec: 'vp8' });
      this.client = client;
      client.on('user-published', async (user, kind) => {
        if (kind !== 'audio' || this.client !== client) return;
        try {
          await client.subscribe(user, 'audio');
        } catch {
          return;
        }
        if (this.client !== client) return;
        this.remotes.set(Number(user.uid), user);
        this.applyVolume(Number(user.uid));
        user.audioTrack?.play();
        this.paintPeople();
      });
      const drop = (user: IAgoraRTCRemoteUser) => {
        if (this.client !== client) return;
        this.remotes.delete(Number(user.uid));
        this.speaking.delete(Number(user.uid));
        this.paintPeople();
      };
      client.on('user-unpublished', (user, kind) => {
        if (kind === 'audio') drop(user);
      });
      client.on('user-left', drop);
      await client.join(String(data.appId), ch, String(data.token), Number(data.uid ?? this.me));
      if (gen !== this.gen) {
        void client.leave().catch(() => undefined);
        return;
      }
      this.set({ phase: 'on' });
      this.startPoll();
      // The mic was on in the last room (a rematch, a reconnect): keep it on.
      if (this.state.open) await this.openMic(true);
    } catch {
      if (gen !== this.gen) return;
      this.set({ phase: 'failed' });
      this.scheduleRetry(20_000);
    }
  }

  private scheduleRetry(ms: number) {
    if (this.retry) window.clearTimeout(this.retry);
    const gen = this.gen;
    this.retry = window.setTimeout(() => {
      this.retry = null;
      if (gen === this.gen && this.ch && this.state.phase !== 'on') void this.join();
    }, ms);
  }

  /** Try again now (the failed state's button). */
  reconnect() {
    if (!this.ch) return;
    const ch = this.ch;
    const me = this.me;
    const board = !!this.line;
    this.leave();
    this.ch = ch;
    this.me = me;
    if (board) this.joinBoard();
    else void this.join();
    this.line?.expect([...this.names.keys()].filter((uid) => uid !== me));
  }

  private leave() {
    this.gen++;
    if (this.retry) window.clearTimeout(this.retry);
    this.retry = null;
    if (this.poll) window.clearInterval(this.poll);
    this.poll = null;
    const client = this.client;
    const mic = this.mic;
    this.line?.stop();
    this.line = null;
    this.handedOver = false;
    this.client = null;
    this.mic = null;
    this.remotes.clear();
    this.speaking.clear();
    this.ch = null;
    this.me = 0;
    this.gains.clear();
    try {
      mic?.stop();
      mic?.close();
    } catch {
      /* already closed */
    }
    if (client) void client.leave().catch(() => undefined);
    this.set({ live: false, speaking: false, needsTap: false, mode: 'all' });
  }

  // ---------------------------------------------------------------- playback

  private applyVolume(uid: number) {
    const track = this.remotes.get(uid)?.audioTrack;
    if (!track) return;
    const gain = this.mutes.has(uid) ? 0 : this.gains.get(uid) ?? 1;
    try {
      track.setVolume(Math.round(gain * 100));
    } catch {
      /* track went away */
    }
  }

  /** After the browser blocked sound: one tap plays everyone again. */
  resume() {
    for (const user of this.remotes.values()) user.audioTrack?.play();
    this.set({ needsTap: false });
  }

  toggleMute(uid: number) {
    if (this.mutes.has(uid)) this.mutes.delete(uid);
    else this.mutes.add(uid);
    try {
      localStorage.setItem(MUTES_KEY, JSON.stringify([...this.mutes]));
    } catch {
      /* private mode */
    }
    this.applyVolume(uid);
    this.paintPeople();
  }

  private startPoll() {
    if (this.poll) window.clearInterval(this.poll);
    this.poll = window.setInterval(() => {
      let changed = false;
      for (const [uid, user] of this.remotes) {
        const level = user.audioTrack?.getVolumeLevel?.() ?? 0;
        const audible = !this.mutes.has(uid) && (this.gains.get(uid) ?? 1) > 0.02;
        const on = audible && level > SPEAKING_LEVEL;
        if (on !== this.speaking.has(uid)) {
          if (on) this.speaking.add(uid);
          else this.speaking.delete(uid);
          changed = true;
        }
      }
      const mine = this.state.live && (this.mic?.getVolumeLevel?.() ?? 0) > SPEAKING_LEVEL;
      if (mine !== this.state.speaking) this.set({ speaking: mine });
      if (changed) this.paintPeople();
    }, POLL_MS);
  }

  // ---------------------------------------------------------------- mic

  private async openMic(keepOpen: boolean): Promise<boolean> {
    const client = this.client;
    const line = this.handedOver ? null : this.line;
    if ((!client && !line) || this.state.phase !== 'on') return false;
    try {
      if (!this.mic && line) {
        const gen = this.gen;
        const mic = await line.openMic();
        if (gen !== this.gen) {
          mic.close();
          return false;
        }
        this.mic = mic;
      } else if (!this.mic && client) {
        const AgoraRTC = (await import('agora-rtc-sdk-ng')).default;
        const mic = await AgoraRTC.createMicrophoneAudioTrack({
          encoderConfig: 'speech_standard',
          AEC: true,
          ANS: true,
          AGC: true,
        });
        if (this.client !== client) {
          mic.close();
          return false;
        }
        this.mic = mic;
        await client.publish([mic]);
      }
      await this.mic?.setMuted(false);
      this.set({ live: true, open: keepOpen, micBlocked: false });
      return true;
    } catch (e) {
      const name = (e as { name?: string; code?: string } | null)?.name || (e as { code?: string } | null)?.code || '';
      this.set({ micBlocked: /NotAllowed|PERMISSION_DENIED|Permission/i.test(String(name)) || this.state.micBlocked, live: false });
      return false;
    }
  }

  async closeMic() {
    try {
      await this.mic?.setMuted(true);
    } catch {
      /* closed */
    }
    this.set({ live: false, open: false, speaking: false });
  }

  /** The mic button's tap: open mic on or off. */
  async toggleMic() {
    if (this.state.live) await this.closeMic();
    else await this.openMic(true);
  }

  /** Hold to talk: on while pressed. */
  async holdStart() {
    if (this.state.open) return;
    this.holding = true;
    const ok = await this.openMic(false);
    // Let go before the mic was ready.
    if (ok && !this.holding) await this.closeMic();
  }

  async holdEnd() {
    this.holding = false;
    if (!this.state.open && this.state.live) await this.closeMic();
  }
}

export const gameVoice = new GameVoice();
