import { edgeWhepEndpointFor, edgeWhipEndpointFor, fetchTurnServers, whepEndpointFor, whipEndpointFor } from '@/lib/live-ingest';
import { publishToWhip, type WhipSession } from '@/lib/livepeer/whip';
import { subscribeToWhep, type WhepSubscription } from '@/lib/livepeer/whep';

export type Pass = { corner: number; title: string; path: string; voice: string; key: string };
const wait = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));
const RATE = { maxBitrateKbps: 1100, maxFramerate: 24 };

/** Keeps a line up until it is told to stop: straight to the live server, or through the relay where that is blocked. */
function keep<S extends { stop: () => Promise<void> }>(open: (relay: boolean, dropped: () => void) => Promise<S>, state: (up: boolean) => void) {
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
  return () => { stopped = true; void line?.stop(); };
}

/** Sends a host's picture and voice, and their voice alone for whoever the picture has no room for. */
export function goOnAir({ path, voice, key }: Pass, video: MediaStreamTrack, audio: MediaStreamTrack | undefined, state: (up: boolean) => void) {
  const send = (playbackId: string, tracks: MediaStreamTrack[], told: (up: boolean) => void) => keep<WhipSession>(async (relay, dropped) => {
    const stream = { provider: 'mediamtx', playbackId, streamKey: key }, { url, token } = relay ? edgeWhipEndpointFor(stream) : whipEndpointFor(stream);
    return publishToWhip({
      streamKey: key, stream: new MediaStream(tracks), endpoint: url, token, videoEncoding: RATE, iceServers: relay ? await fetchTurnServers() : undefined,
      onStateChange: next => { if (next === 'live') told(true); if (next === 'failed' || next === 'closed') dropped(); },
    });
  }, told);
  const ends = [send(path, audio ? [video, audio] : [video], state)];
  if (audio) ends.push(send(voice, [audio], () => undefined));
  return () => ends.forEach(end => end());
}

/** Plays a host for someone standing at their corner: picture and voice, or the voice alone. */
export function listen(path: string, picture: boolean, element: HTMLVideoElement, playing: (up: boolean) => void) {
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
  return () => { end(); element.removeEventListener('playing', started); element.srcObject = null; };
}
