/**
 * A two-player board's voice, over Cloudflare (workers/game-voice). Each
 * browser connects to Cloudflare and never to the other player, so neither
 * can see the other's address.
 *
 * Nothing is sent until a mic is opened. When either side cannot get through,
 * or the other player is on a page without this line, both go to Agora.
 */
import { voiceOrigin } from './voice-origin';

/** What the voice controller needs from a voice or a microphone. Agora's tracks have the same shape. */
export interface Sound { setVolume(volume: number): unknown; play(): unknown; getVolumeLevel(): number }
export interface Microphone { setMuted(muted: boolean): Promise<unknown>; getVolumeLevel(): number; stop(): void; close(): void }

export interface BoardLineEvents {
  /** In the room: the mic can be opened. */
  ready(): void;
  /** Someone can be heard, or no longer. */
  voice(uid: number, sound: Sound | null): void;
  /** The browser holds sound back until a tap. */
  held(): void;
  /** Carry on over Agora. Called once; the line sends and plays nothing after it. */
  agora(): void;
  /** On this board from another tab, which has the line now. */
  replaced(): void;
}

/** How long a player at the board may be missing from the line, or the line itself be down, before both move to Agora. */
const MISSING_MS = 10_000;
const CONNECT_MS = 8000, BLIP_MS = 3500, REPLY_MS = 12_000, FAILURES = 3;
const ICE: RTCConfiguration = { iceServers: [{ urls: 'stun:stun.cloudflare.com:3478' }], bundlePolicy: 'max-bundle' };

type Reply = { sdp?: string; ok?: true; error?: string };
type Said = { t: string; id?: number; via?: string; people?: { uid: number; live: string | null }[] } & Reply;

/** Ends a phrase's packets between words, and keeps a muted mic's place without filling the line. */
export const quietOpus = (sdp: string) => sdp.replace(/^(a=fmtp:(\d+) .*useinbandfec=1.*)$/m, '$1;usedtx=1;maxaveragebitrate=32000');

async function gathered(pc: RTCPeerConnection) {
  if (pc.iceGatheringState === 'complete') return;
  await new Promise<void>(done => {
    const timer = setTimeout(done, 1000);
    pc.addEventListener('icegatheringstatechange', () => { if (pc.iceGatheringState === 'complete') { clearTimeout(timer); done(); } });
  });
}

/** Resolves when it is up; `lost` hears once when it goes down for good after that. */
function up(pc: RTCPeerConnection, lost: () => void) {
  return new Promise<void>((resolve, reject) => {
    let was = false, blip: ReturnType<typeof setTimeout> | undefined;
    const late = setTimeout(() => reject(new Error('timed out')), CONNECT_MS);
    const down = () => { clearTimeout(blip); clearTimeout(late); pc.onconnectionstatechange = null; if (was) lost(); else reject(new Error('failed')); };
    pc.onconnectionstatechange = () => {
      clearTimeout(blip);
      if (pc.connectionState === 'connected') { was = true; clearTimeout(late); resolve(); }
      else if (pc.connectionState === 'failed') down();
      // Often a moment without signal, which mends itself.
      else if (pc.connectionState === 'disconnected') blip = setTimeout(down, BLIP_MS);
    };
  });
}

const close = (pc: RTCPeerConnection | null) => { if (pc) { pc.onconnectionstatechange = pc.ontrack = null; pc.close(); } };

export function openBoardLine(channel: string, token: string, on: BoardLineEvents) {
  let ws: WebSocket | null = null, over = false, moved = false, inside = false, asks = 0, failures = 0, tries = 0;
  let others: { uid: number; live: string | null }[] = [], expected: number[] = [];
  let missing: ReturnType<typeof setTimeout> | undefined, down: ReturnType<typeof setTimeout> | undefined, again: ReturnType<typeof setTimeout> | undefined;
  let sending: RTCPeerConnection | null = null, hearing: RTCPeerConnection | null = null, heard: { uid: number; live: string; element?: HTMLAudioElement } | null = null;
  let track: MediaStreamTrack | null = null;
  const waiting = new Map<number, (reply: Reply) => void>();

  const say = (data: object) => { if (ws?.readyState === WebSocket.OPEN) ws.send(JSON.stringify(data)); };
  const ask = (t: string, body: object = {}) => new Promise<Reply>(resolve => {
    const id = ++asks, timer = setTimeout(() => finish({ error: 'late' }), REPLY_MS);
    const finish = (reply: Reply) => { clearTimeout(timer); waiting.delete(id); resolve(reply); };
    waiting.set(id, finish);
    say({ t, id, ...body });
  });
  const dead = () => over || moved;

  const hush = () => {
    if (heard) on.voice(heard.uid, null);
    if (heard?.element) heard.element.srcObject = null;
    close(hearing); hearing = heard = null;
  };
  /** Both players to Agora. The line stays open only so that whoever comes back is told. */
  const toAgora = (tell: boolean) => {
    if (dead()) return;
    moved = true;
    if (tell) say({ t: 'agora' });
    [missing, down, again].forEach(clearTimeout);
    hush(); close(sending); sending = null;
    on.agora();
  };
  const failed = () => { if (++failures >= FAILURES) toAgora(true); return !dead(); };

  /** Everyone at the board should turn up here within a few seconds. */
  const look = () => {
    const away = expected.some(uid => !others.some(other => other.uid === uid));
    if (!away || !inside) { clearTimeout(missing); missing = undefined; } else missing ??= setTimeout(() => toAgora(true), MISSING_MS);
  };

  const send = async (): Promise<void> => {
    const mic = track;
    if (!mic || dead() || !inside) return;
    close(sending);
    const pc = sending = new RTCPeerConnection(ICE);
    const mine = () => sending === pc && !dead();
    try {
      const { mid } = await (async () => {
        const way = pc.addTransceiver(mic, { direction: 'sendonly' });
        await pc.setLocalDescription(await pc.createOffer());
        await gathered(pc);
        return way;
      })();
      const reply = await ask('publish', { sdp: pc.localDescription!.sdp, mid });
      if (!mine()) return close(pc);
      if (!reply.sdp) throw new Error(reply.error);
      const connected = up(pc, () => { if (mine() && failed()) void send(); });
      connected.catch(() => undefined);
      await pc.setRemoteDescription({ type: 'answer', sdp: quietOpus(reply.sdp) });
      await connected;
      if (mine()) say({ t: 'live' });
    } catch {
      if (mine() && failed()) await send();
    }
  };

  const hear = async (): Promise<void> => {
    const from = others.find(({ live }) => live);
    if (dead()) return;
    if (!from) return hush();
    if (heard?.live === from.live) return;
    hush();
    const mine = heard = { uid: from.uid, live: from.live! } as NonNullable<typeof heard>;
    const pc = hearing = new RTCPeerConnection(ICE);
    const current = () => heard === mine && !dead();
    const retry = () => { if (current() && failed()) { hush(); void hear(); } };
    try {
      const reply = await ask('pull');
      if (!current()) return close(pc);
      // They hung up while we asked. The next list says when they are back.
      if (reply.error === 'quiet') return hush();
      if (!reply.sdp) throw new Error(reply.error);
      const connected = up(pc, retry);
      connected.catch(() => undefined);
      pc.ontrack = ({ track: voice, receiver }) => {
        const element = mine.element = new Audio();
        element.autoplay = true;
        element.srcObject = new MediaStream([voice]);
        const play = () => element.play().catch((error: Error) => { if (error?.name === 'NotAllowedError' && current()) on.held(); });
        on.voice(mine.uid, {
          setVolume: volume => { element.volume = volume / 100; element.muted = volume === 0; }, play,
          getVolumeLevel: () => receiver.getSynchronizationSources?.()[0]?.audioLevel ?? 0,
        });
      };
      await pc.setRemoteDescription({ type: 'offer', sdp: reply.sdp });
      await pc.setLocalDescription(await pc.createAnswer());
      await gathered(pc);
      const { ok, error } = await ask('answer', { sdp: pc.localDescription!.sdp });
      if (!ok) throw new Error(error);
      await connected;
    } catch { retry(); }
  };

  const connect = () => {
    if (dead()) return;
    const line = ws = new WebSocket(`${voiceOrigin()}/${channel}`);
    down ??= setTimeout(() => toAgora(false), MISSING_MS);
    line.onopen = () => say({ t: 'join', token });
    line.onmessage = ({ data }) => {
      if (ws !== line || over) return;
      let said: Said;
      try { said = JSON.parse(String(data)); } catch { return; }
      if (said.t === 're') return waiting.get(said.id!)?.(said);
      if (said.t === 'agora') return toAgora(false);
      // Agora's own check has the last word, and asks again when the game server was only slow.
      if (said.t === 'refused') return toAgora(false);
      if (said.t === 'replaced') { if (!moved) { stop(); on.replaced(); } return; }
      if (moved) return;
      if (said.t === 'in') {
        clearTimeout(down); down = undefined; inside = true; tries = 0;
        if (said.via !== 'cloudflare') return toAgora(false);
        on.ready(); look();
        // A new line knows nothing of the mic that was up on the old one.
        void send();
      }
      if (said.t === 'people') { others = said.people ?? []; look(); void hear(); }
    };
    line.onclose = () => {
      if (ws !== line) return;
      inside = false; clearTimeout(missing); missing = undefined;
      waiting.forEach(finish => finish({ error: 'closed' }));
      if (dead()) return;
      down ??= setTimeout(() => toAgora(false), MISSING_MS);
      again = setTimeout(connect, Math.min(400 * 2 ** tries++, 3000));
    };
  };

  const stop = () => {
    if (over) return;
    over = true;
    [missing, down, again].forEach(clearTimeout);
    hush(); close(sending); sending = null;
    ws?.close(); ws = null;
  };

  connect();
  return {
    stop,
    /** Who the game server says is at the board, besides you. */
    expect(uids: number[]) { expected = uids; if (!dead()) look(); },
    async openMic(): Promise<Microphone> {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
      const [mic] = stream.getAudioTracks();
      const shut = () => { mic.stop(); if (track === mic) track = null; };
      if (dead()) { shut(); throw new Error('closed'); }
      track = mic;
      const air = new AudioContext(), meter = air.createAnalyser(), wave = new Float32Array(meter.fftSize);
      air.createMediaStreamSource(stream).connect(meter);
      void send();
      return {
        setMuted: async muted => { mic.enabled = !muted; },
        getVolumeLevel: () => { meter.getFloatTimeDomainData(wave); return Math.min(1, Math.sqrt(wave.reduce((sum, at) => sum + at * at, 0) / wave.length) * 2); },
        stop: shut,
        close: () => { shut(); void air.close().catch(() => undefined); },
      };
    },
  };
}
export type BoardLine = ReturnType<typeof openBoardLine>;
