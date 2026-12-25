import { edgeWhepEndpointFor, edgeWhipEndpointFor, fetchTurnServers, whepEndpointFor, whipEndpointFor } from '@/lib/live-ingest';
import { publishToWhip, type WhipSession } from '@/lib/livepeer/whip';
import { subscribeToWhep, type WhepSubscription } from '@/lib/livepeer/whep';

export type Pass = { corner: number; title: string; path: string; voice: string; key: string };
const wait = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));
const RATE = { maxBitrateKbps: 1100, maxFramerate: 24 };

/** Stops a line when called, and says how loud the voice on it is. */
export type Line = { (): void; loudness: () => Promise<number> };
/** Keeps a line up until it is told to stop: straight to the live server, or through the relay where that is blocked. */
function keep<S extends { stop: () => Promise<void>; loudness?: () => Promise<number> }>(open: (relay: boolean, dropped: () => void) => Promise<S>, state: (up: boolean) => void): Line {
  let line: S | undefined, stopped = false;
  void (async () => {
    for (let tries = 0; !stopped; tries++) {
      let drop = () => {};
      const dropped = new Promise<void>(resolve => { drop = resolve; });
      try {
        const next = await open(tries % 3 === 2, drop);
        if (stopped) { void next.stop(); return; }
        line = next;
        const since = Date.now();
        await dropped;
        if (Date.now() - since > 15_000) tries = -1;
        void next.stop();
      } catch { /* tried again below */ }
      line = undefined;
      if (!stopped) { state(false); await wait(Math.min(1200 * (tries + 1), 6000)); }
    }
  })();
  return Object.assign(() => { stopped = true; void line?.stop(); }, { loudness: async () => await line?.loudness?.() ?? 0 });
}

/** Sends a host's picture and voice, and their voice alone for whoever the picture has no room for. */
export function goOnAir({ path, voice, key }: Pass, video: MediaStreamTrack, audio: MediaStreamTrack | undefined, state: (up: boolean) => void): Line {
  const send = (playbackId: string, tracks: MediaStreamTrack[], told: (up: boolean) => void) => keep<WhipSession>(async (relay, dropped) => {
    const stream = { provider: 'mediamtx', playbackId, streamKey: key }, { url, token } = relay ? edgeWhipEndpointFor(stream) : whipEndpointFor(stream);
    return publishToWhip({
      streamKey: key, stream: new MediaStream(tracks), endpoint: url, token, videoEncoding: RATE, iceServers: relay ? await fetchTurnServers() : undefined,
      onStateChange: next => { if (next === 'live') told(true); if (next === 'failed' || next === 'closed') dropped(); },
    });
  }, told);
  const ends = [send(path, audio ? [video, audio] : [video], state)];
  if (audio) ends.push(send(voice, [audio], () => undefined));
  return Object.assign(() => ends.forEach(end => end()), { loudness: ends[0].loudness });
}

/** Plays a host for someone standing at their corner: picture and voice, or the voice alone. */
export function listen(path: string, picture: boolean, element: HTMLVideoElement, playing: (up: boolean) => void): Line {
  const end = keep<WhepSubscription>(async (relay, dropped) => {
    const stream = { provider: 'mediamtx', playbackId: path };
    const line = await subscribeToWhep({
      playbackId: path, endpoint: relay ? edgeWhepEndpointFor(stream) : whepEndpointFor(stream), iceServers: relay ? await fetchTurnServers() : undefined,
      onStateChange: next => { if (next === 'failed' || next === 'closed') dropped(); },
    });
    // A player that is also handed an empty picture waits for its first frame and never makes a sound.
    element.srcObject = picture ? line.stream : new MediaStream(line.stream.getAudioTracks());
    void element.play().catch(() => undefined);
    return line;
  }, playing);
  const started = () => playing(true);
  element.addEventListener('playing', started);
  return Object.assign(() => { end(); element.removeEventListener('playing', started); element.srcObject = null; }, { loudness: end.loudness });
}
