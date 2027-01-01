import type { IAgoraRTCRemoteUser, ILocalAudioTrack, ILocalVideoTrack } from 'agora-rtc-sdk-ng';
import { createGuestMixer } from '@/lib/livepeer/guest-mixer';
import { preferH264, withOpusFec } from '@/lib/livepeer/whip';
import { phoneTiles, type MixSeat } from './phone-mix-seats';

// Only native owns the stream key and makes authenticated requests. This page
// gets a single room grant, a local camera feed and the browser-side WHIP SDP.
type Start = {
  kind: 'start'; generation: number; channel: string; uid: number; label: string;
  appId: string; token: string; sdp: string; seats: MixSeat[]; camera: boolean; mic: boolean;
};
type Command = Start | ({ generation: number } & (
  | { kind: 'seats'; seats: MixSeat[] }
  | { kind: 'devices'; camera: boolean; mic: boolean }
  | { kind: 'renew'; token: string }
  | { kind: 'offer'; id: number; iceServers: RTCIceServer[] }
  | { kind: 'answer'; id: number; sdp: string }
  | { kind: 'close'; id: number }
  | { kind: 'stop' }
));
type Bridge = Window & {
  ReactNativeWebView?: { postMessage: (message: string) => void };
  receiveLiveMix?: (message: Command) => void;
};
const bridge = window as Bridge;
const post = (body: object) => bridge.ReactNativeWebView?.postMessage(JSON.stringify(body));

async function gathered(pc: RTCPeerConnection, description: RTCSessionDescriptionInit) {
  await pc.setLocalDescription(description);
  if (pc.iceGatheringState !== 'complete') await new Promise<void>((done) => {
    const finish = () => {
      clearTimeout(timer);
      pc.removeEventListener('icegatheringstatechange', check);
      done();
    };
    const check = () => { if (pc.iceGatheringState === 'complete') finish(); };
    const timer = setTimeout(finish, 4500);
    pc.addEventListener('icegatheringstatechange', check);
    check();
  });
  const sdp = pc.localDescription?.sdp;
  if (!sdp || !sdp.includes('a=candidate:')) throw new Error('No media route');
  return sdp;
}

function openRoom(start: Start, sdk: typeof import('agora-rtc-sdk-ng').default) {
  const local = new RTCPeerConnection({ iceServers: [] });
  const client = sdk.createClient({ mode: 'rtc', codec: 'vp8' });
  const preview = document.querySelector('video')!;
  const published: (ILocalAudioTrack | ILocalVideoTrack)[] = [];
  const sources = new Map<number, { uid: number; video?: MediaStreamTrack; audio?: MediaStreamTrack }>();
  const pending = new Set<string>();
  let hostVideo: MediaStreamTrack | null = null;
  let hostAudio: MediaStreamTrack | null = null;
  let camera = start.camera;
  let mic = start.mic;
  let seats = start.seats;
  let ready = false;
  let joined = false;
  let stopped = false;
  let uplink: RTCPeerConnection | null = null;
  let id = 0;
  let lastFrame = 0;
  let waitingSince = 0;
  const send = (body: object) => { if (!stopped) post({ generation: start.generation, ...body }); };
  const lost = () => send({ kind: 'lost' });
  const mixer = createGuestMixer({
    width: 540, height: 960, fps: 24,
    onFrame(hostReady, guestReady) {
      lastFrame = performance.now();
      if (ready || !joined || !mixer.audioRunning() || (camera && !hostReady)) return;
      const tiles = phoneTiles(seats, [...sources.values()]);
      if (!guestReady && !tiles.some(tile => tile.audio && !tile.audio.muted)) return;
      if (tiles.some(tile => tile.video) && !guestReady) return;
      if (local.connectionState !== 'connected' || !mixer.output()) return;
      ready = true;
      send({ kind: 'prepared' });
    },
  });
  const sync = () => {
    if (stopped) return;
    mixer.setGuests(phoneTiles(seats, [...sources.values()]));
  };
  const allowed = (uid: number, kind: 'audio' | 'video') =>
    seats.some(seat => seat.uid === uid && (kind === 'video' || !seat.muted));
  const subscribe = async (user: IAgoraRTCRemoteUser, kind: 'audio' | 'video') => {
    const uid = Number(user.uid);
    const key = uid + ':' + kind;
    if (stopped || pending.has(key) || !allowed(uid, kind) || sources.get(uid)?.[kind]) return;
    pending.add(key);
    try {
      if (kind === 'audio' && !user.audioTrack) await client.subscribe(user, 'audio');
      if (kind === 'video' && !user.videoTrack) await client.subscribe(user, 'video');
      if (stopped || !allowed(uid, kind) || !client.remoteUsers.some(remote => remote.uid === user.uid)) return;
      const track = (kind === 'audio' ? user.audioTrack : user.videoTrack)?.getMediaStreamTrack();
      if (!track) return;
      const source = { ...sources.get(uid), uid, [kind]: track };
      sources.set(uid, source);
      track.onended = () => {
        const current = sources.get(uid);
        if (!current || current[kind] !== track) return;
        delete current[kind];
        sync();
      };
      sync();
    } finally { pending.delete(key); }
  };
  const discover = () => {
    for (const user of client.remoteUsers) {
      if (user.hasAudio) void subscribe(user, 'audio').catch(() => undefined);
      if (user.hasVideo) void subscribe(user, 'video').catch(() => undefined);
    }
  };
  const devices = () => {
    if (hostVideo) hostVideo.enabled = camera;
    if (hostAudio) hostAudio.enabled = mic;
    for (const track of published) {
      const copy = track.getMediaStreamTrack();
      copy.enabled = copy.kind === 'video' ? camera : mic;
    }
  };
  local.ontrack = ({ track }) => {
    if (track.kind === 'audio') hostAudio = track;
    if (track.kind === 'video') hostVideo = track;
    devices();
  };
  local.onconnectionstatechange = () => {
    if (local.connectionState === 'failed' || (joined && local.connectionState === 'closed')) lost();
  };
  client.on('user-published', (user, kind) => {
    if (kind === 'video' || kind === 'audio') void subscribe(user, kind).catch(() => undefined);
  });
  client.on('user-unpublished', (user, kind) => {
    const source = sources.get(Number(user.uid));
    if (source && (kind === 'video' || kind === 'audio')) delete source[kind];
    sync();
  });
  client.on('user-left', user => { sources.delete(Number(user.uid)); sync(); });
  client.on('token-privilege-will-expire', () => send({ kind: 'renew' }));
  client.on('token-privilege-did-expire', lost);
  client.on('connection-state-change', state => { if (joined && state === 'DISCONNECTED') lost(); });

  const startMedia = async () => {
    await local.setRemoteDescription({ type: 'offer', sdp: start.sdp });
    const answer = await gathered(local, await local.createAnswer());
    if (stopped) return;
    send({ kind: 'localAnswer', sdp: answer });
    await client.join(start.appId, start.channel, start.token, start.uid);
    if (stopped) { await client.leave(); return; }
    // The guest hears only the host. The mixed return would echo their own mic.
    if (hostVideo) published.push(sdk.createCustomVideoTrack({ mediaStreamTrack: hostVideo.clone() }));
    if (hostAudio) published.push(sdk.createCustomAudioTrack({ mediaStreamTrack: hostAudio.clone() }));
    if (!published.length) throw new Error('No host tracks');
    devices();
    await client.publish(published);
    if (stopped) return;
    await mixer.start({ video: hostVideo, audio: hostAudio }, start.label);
    if (stopped) { await mixer.stop(); return; }
    sync();
    const stream = mixer.preview();
    if (!stream || !mixer.output()) throw new Error('No mixed stream');
    preview.srcObject = stream;
    preview.muted = true;
    await preview.play();
    if (stopped) return;
    joined = true;
    send({ kind: 'waiting' });
    discover();
  };

  const tick = window.setInterval(() => {
    if (stopped) return;
    if (joined) discover();
    if (joined && !ready) {
      const expected = client.remoteUsers.some(user =>
        (user.hasAudio && allowed(Number(user.uid), 'audio')) ||
        (user.hasVideo && allowed(Number(user.uid), 'video')));
      if (!expected) waitingSince = 0;
      else if (!waitingSince) waitingSince = performance.now();
      else if (performance.now() - waitingSince > 15000) { lost(); return; }
    }
    if (joined && (!mixer.audioRunning() || performance.now() - lastFrame > 5000)) { lost(); return; }
    send({ kind: 'pulse' });
    const pc = uplink;
    if (pc?.connectionState === 'connected') {
      void pc.getStats().then(reports => {
        if (pc !== uplink) return;
        reports.forEach(report => {
          if (report.type === 'outbound-rtp' && report.kind === 'video') {
            send({ kind: 'stats', id, framesPerSecond: report.framesPerSecond, bytesSent: report.bytesSent });
          }
        });
      }).catch(() => undefined);
    }
  }, 2000);
  const closeUplink = () => {
    const pc = uplink;
    uplink = null;
    pc?.close();
  };
  const stop = () => {
    if (stopped) return;
    stopped = true;
    window.clearInterval(tick);
    closeUplink();
    local.close();
    preview.srcObject = null;
    void mixer.stop();
    client.removeAllListeners();
    published.forEach(track => track.close());
    void client.leave().catch(() => undefined);
  };
  const handle = async (command: Command) => {
    if (stopped || command.generation !== start.generation) return;
    switch (command.kind) {
      case 'start': return startMedia();
      case 'seats':
        seats = command.seats;
        for (const [uid] of sources) if (!seats.some(s => s.uid === uid)) sources.delete(uid);
        sync();
        discover();
        break;
      case 'devices':
        camera = command.camera;
        mic = command.mic;
        devices();
        break;
      case 'renew': await client.renewToken(command.token); break;
      case 'stop': stop(); break;
      case 'close': if (id === command.id) closeUplink(); break;
      case 'offer': {
        closeUplink();
        id = command.id;
        const output = mixer.output();
        if (!ready || !output) throw new Error('No mixed stream');
        const pc = new RTCPeerConnection({ iceServers: command.iceServers });
        uplink = pc;
        pc.onconnectionstatechange = () => {
          if (pc === uplink) send({ kind: 'state', id, state: pc.connectionState });
        };
        for (const track of output.getTracks()) {
          const transceiver = pc.addTransceiver(track, { direction: 'sendonly', streams: [output] });
          if (track.kind === 'video' && !preferH264(transceiver)) throw new Error('No H.264 sender');
        }
        try {
          const offer = await pc.createOffer();
          const sdp = await gathered(pc, { type: 'offer', sdp: withOpusFec(offer.sdp ?? '') });
          if (pc === uplink) send({ kind: 'offer', id, sdp });
        } catch { if (pc === uplink) lost(); }
        break;
      }
      case 'answer': {
        const pc = uplink;
        if (id !== command.id || !pc) return;
        try { await pc.setRemoteDescription({ type: 'answer', sdp: command.sdp }); }
        catch { if (pc === uplink) lost(); }
        break;
      }
    }
  };
  return { handle, stop, lost };
}

async function boot() {
  if (!bridge.ReactNativeWebView || !window.isSecureContext || !window.RTCPeerConnection ||
      !window.AudioContext || !HTMLCanvasElement.prototype.captureStream) return;
  if (!RTCRtpSender.getCapabilities?.('video')?.codecs.some(codec => /\/h264$/i.test(codec.mimeType)) ||
      typeof RTCRtpTransceiver.prototype.setCodecPreferences !== 'function') return;
  const sdk = (await import('agora-rtc-sdk-ng')).default;
  if (!sdk.checkSystemRequirements()) return;
  sdk.setLogLevel(3);
  let room: ReturnType<typeof openRoom> | undefined;
  bridge.receiveLiveMix = command => {
    if (command.kind === 'start') {
      room?.stop();
      room = openRoom(command, sdk);
    }
    const current = room;
    if (current) void current.handle(command).catch(current.lost);
  };
  window.addEventListener('pagehide', () => room?.stop(), { once: true });
  post({ kind: 'ready', version: 1 });
}
void boot().catch(() => post({ kind: 'unsupported' }));
