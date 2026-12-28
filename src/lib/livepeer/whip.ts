/**
 * WHIP publisher (WebRTC-HTTP Ingestion Protocol, RFC 9725)
 * =========================================================
 * Publishes a local MediaStream straight from the browser to Livepeer, so a
 * creator can go live from a webcam or a phone instead of installing OBS.
 *
 * The stream key is the same one the RTMP path already hands out — Livepeer
 * accepts either ingest against the same stream — so nothing on the Riftn
 * backend or the HLS playback side has to change. A stream published here
 * comes out of the same `playbackId` the feed cards already read.
 *
 * Protocol, in full:
 *   POST {base}/{streamKey}   Content-Type: application/sdp   body: SDP offer
 *     -> 201 Created, body: SDP answer, Location: session resource URL
 *   DELETE {resource}   ends the session
 *
 * Livepeer answers the POST with a 307 to a regional catalyst node. 307 (not
 * 302) is what the spec mandates precisely because it preserves the method and
 * body, so fetch's default redirect handling carries the offer through
 * untouched. The Location header may be relative, so it is resolved against
 * `response.url` — the URL *after* the redirect — not against the base.
 */

import { createLogger } from '@/lib/logger';
import { paceDisplayFrames, type DisplayFramePacer } from './display-frame-pacer';
import { displaySurfaceOf } from './display-capture';
import { encodingForTrack } from './capture-card';
import { ICE_SERVERS, waitForIceGathering, resolveSessionResource } from './ice';
import { voiceLevel } from './voice-level';
import { translateCopy as _translateCopy } from '@/i18n/copy';

const logger = createLogger('WHIP');

/** Overridable so a self-hosted catalyst can be pointed at without a rebuild. */
const WHIP_BASE_URL =
  import.meta.env.VITE_LIVEPEER_WHIP_URL || 'https://livepeer.studio/webrtc';

export type WhipState =
  | 'connecting'
  | 'live'
  | 'reconnecting'
  | 'failed'
  | 'closed';

/**
 * A response came back and it was a refusal. The status matters to callers as
 * evidence about the PATH, not just the request: our own publish gate refuses
 * with 401 (bad key — the same credentials fail everywhere), while any other
 * status on a self-hosted endpoint came from a middlebox or edge answering in
 * the server's place (observed: 403s on the relay path that never reached
 * nginx, from a phone whose JSON API calls passed in the same minute). Those
 * repeat identically on every retry, so callers fall back instead.
 */
export class WhipHttpError extends Error {
  readonly status: number;
  /** The endpoint the offer was POSTed to. */
  readonly requestedUrl: string;
  /**
   * Where the response actually came from (`response.url`, i.e. after any
   * redirect). Every refusal observed in the field arrived with zero packets
   * at our servers or Cloudflare's edge, so identifying the responder is the
   * whole game: a mismatch with requestedUrl means a redirect was followed,
   * and the body snippet fingerprints whatever answered in our place.
   */
  readonly finalUrl: string;
  readonly contentType: string;
  readonly bodySnippet: string;

  constructor(status: number, requestedUrl: string, finalUrl: string, contentType: string, bodySnippet: string) {
    super(_translateCopy('copy.ab8f2c351837', { defaultValue: 'Streaming server rejected the broadcast (HTTP {{value1}}).', value1: status }));
    this.name = 'WhipHttpError';
    this.status = status;
    this.requestedUrl = requestedUrl;
    this.finalUrl = finalUrl;
    this.contentType = contentType;
    this.bodySnippet = bodySnippet;
  }
}

export interface WhipSession {
  /** A video-only connection cannot gain an audio sender through replaceTrack. */
  readonly hasAudioSender?: boolean;
  /** Tears down the peer connection and DELETEs the session resource. */
  stop: () => Promise<void>;
  /**
   * Swaps the outgoing track without renegotiating — this is how flipping the
   * camera or changing microphone mid-broadcast stays seamless. Passing null
   * mutes the sender at the transport level (viewers see a frozen frame /
   * silence) rather than dropping the track from the session.
   */
  replaceTrack: (kind: 'video' | 'audio', track: MediaStreamTrack | null) => Promise<void>;
  /** Updates the paced screen track after the capture's enabled state changes. */
  syncVideoEnabled: () => void;
  /**
   * The paced copy of a shared screen that is actually on the sender, with the
   * capture it is fed from. Null when the video is not a screen share.
   */
  pacedVideo?: () => { source: MediaStreamTrack; track: MediaStreamTrack } | null;
  /** How loud the microphone on it is right now, from nought to one. */
  loudness?: () => Promise<number>;
}

/** Only reopen a video-only connection for a live share that was actually
 * adopted as the outgoing audio. The normal mixer already has a sender. */
export function needsShareAudioSender(
  session: Pick<WhipSession, 'hasAudioSender'> | null,
  stream: MediaStream | null,
  shared: MediaStreamTrack | null,
): boolean {
  return session?.hasAudioSender === false && shared?.readyState === 'live'
    && stream?.getAudioTracks()[0] === shared;
}

/**
 * What the broadcast is actually putting on the wire, sampled from the sender.
 *
 * A creator's preview is the CAMERA, not the stream, so it stays perfect while
 * viewers watch a frozen frame — the encoder starves, the capture does not. On
 * 2026-09-01 a phone published 74 frames in 77 seconds at ~37 kbit/s while its
 * host saw a flawless self-view and could not work out why the room had gone
 * quiet. These are the numbers that would have said it out loud.
 *
 * `limitation` is the browser's own verdict on WHY it throttled: 'bandwidth'
 * is the uplink, 'cpu' is the phone. They call for opposite advice, and
 * guessing between them from a bitrate alone is how the wrong one gets given.
 */
export interface WhipHealth {
  /** Outbound video, kilobits per second across the last sample window. */
  videoKbps: number;
  /** Frames per second actually ENCODED AND SENT, not captured. */
  fps: number;
  /** Outbound audio, kilobits per second. Near zero on silence even when well. */
  audioKbps: number;
  /** qualityLimitationReason: 'none' | 'bandwidth' | 'cpu' | 'other' | ''. */
  limitation: string;
  /** Round trip to the ingest in ms, where the candidate pair reports one. */
  rttMs: number | null;
  /** What the browser thinks the line carries, kilobits per second. */
  lineKbps?: number | null;
  /** Picture packets lost on the way to the ingest, in percent. */
  lost?: number | null;
  /** What the picture goes out as, such as 'video/H264'. */
  codec?: string;
  /** Frames a second handed to the encoder; 0 where the browser doesn't say. */
  sourceFps: number;
}

/** Under about five frames a second a viewer watches a slideshow. */
const STARVED_FPS = 5;
/** Under this the encoder has given up on the picture to protect the voice. */
const STARVED_KBPS = 150;

/**
 * Frames go into the encoder and none come out. Chrome does this when sound has
 * taken the whole uplink, and reports the limitation as 'none' while it does.
 */
const pictureIsHeldBack = ({ fps, sourceFps }: Pick<WhipHealth, 'fps' | 'sourceFps'>) => fps < 1 && sourceFps >= 3;

/**
 * Whether viewers are getting a failing picture, rather than a merely soft one.
 *
 * A shared window or tab that stands still sends few frames and few bytes, and
 * that is a perfect picture, even while the browser still calls the line slow.
 * So a share is judged by whether the frames that go in come out again, or, when
 * it does move, by the line or the device squeezing it to nothing.
 */
export function pictureIsStarved(
  health: Pick<WhipHealth, 'fps' | 'videoKbps' | 'limitation' | 'sourceFps'>,
  sharing: boolean,
): boolean {
  if (health.fps >= STARVED_FPS && health.videoKbps >= STARVED_KBPS) return false;
  if (!sharing) return true;
  if (health.fps < STARVED_FPS) return health.fps < Math.min(STARVED_FPS, health.sourceFps) / 2;
  return health.limitation === 'bandwidth' || health.limitation === 'cpu';
}

export interface PublishOptions {
  streamKey: string;
  stream: MediaStream;
  /**
   * Full WHIP endpoint. Given, it is used verbatim; otherwise the Livepeer
   * base is joined with the stream key. The self-hosted ingest addresses a
   * stream by its PUBLIC playbackId, so the URL cannot be derived from the
   * key the way Livepeer's can.
   */
  endpoint?: string;
  /** Publish credential, sent as a bearer token. See live-ingest.ts. */
  token?: string;
  /**
   * Extra ICE servers (a TURN relay) appended to the STUN defaults. Given on
   * the relayed path so media can travel even where the ingest's own address
   * is unreachable; the browser still prefers a direct route when one works.
   */
  iceServers?: RTCIceServer[];
  onStateChange?: (state: WhipState, detail?: string) => void;
  /**
   * Sampled every few seconds while the session is connected. The call is
   * wrapped, so a throwing callback can never take a broadcast down.
   */
  onHealth?: (health: WhipHealth) => void;
  /**
   * Ceiling for the video encoder. Left unset the browser picks its own, which
   * for a webcam is right and for a capture card is far too low: a 1080p60
   * game at the default lands around 2.5 Mbit/s and smears on every fast pan.
   */
  videoEncoding?: VideoEncoding;
}

export interface VideoEncoding {
  maxBitrateKbps: number;
  maxFramerate?: number;
}

/** How often the sender is asked what it is really sending. */
const HEALTH_SAMPLE_MS = 3000;

/** Room for music in stereo; speech never gets near it. */
const AUDIO_FULL_BPS = 256_000;
/** Still clean for speech and fine for music, at a quarter of the line. */
const AUDIO_LEAN_BPS = 64_000;
/** Below this a line-limited picture is losing frames, not just detail. */
const STARVED_VIDEO_KBPS = 1000;
/** This many frames taken in with none sent is a dead encoder, not a slow line. */
const H264_DEAD_FRAMES = 120;
const LEAN_AFTER_SAMPLES = 2;
const FULL_AFTER_SAMPLES = 10;

/**
 * Sound gives way to the picture on a weak uplink.
 *
 * The browser serves sound first, so full-quality sound took 256 kbit/s of a
 * 350 kbit/s line and left the picture a frame every few seconds, which every
 * viewer then saw as a freeze. Feed it each health sample; it answers the new
 * sound ceiling when that should change, and null otherwise. Going back up
 * waits for half a minute of a healthy line, so it cannot flap.
 */
export function createAudioYield(): (
  health: Pick<WhipHealth, 'videoKbps' | 'limitation' | 'fps' | 'sourceFps'>,
) => number | null {
  let lean = false;
  let streak = 0;
  return (health) => {
    const { videoKbps } = health;
    const squeezed = health.limitation === 'bandwidth' || pictureIsHeldBack(health);
    const turn = lean ? !squeezed || videoKbps >= STARVED_VIDEO_KBPS * 2 : squeezed && videoKbps < STARVED_VIDEO_KBPS;
    streak = turn ? streak + 1 : 0;
    if (streak < (lean ? FULL_AFTER_SAMPLES : LEAN_AFTER_SAMPLES)) return null;
    streak = 0;
    lean = !lean;
    return lean ? AUDIO_LEAN_BPS : AUDIO_FULL_BPS;
  };
}

async function setAudioCeiling(sender: RTCRtpSender | undefined, maxBitrate: number): Promise<void> {
  try {
    const params = sender?.getParameters();
    if (!sender || !params?.encodings?.length) return;
    params.encodings[0].maxBitrate = maxBitrate;
    await sender.setParameters(params);
  } catch (error) {
    logger.warn('Could not change the sound bitrate', error);
  }
}

/**
 * Ask the Opus encoder for in-band forward error correction and stereo. The
 * publish leg loses packets in bursts on home uplinks, and every missing 20ms
 * audio frame is an audible click at the viewer; FEC lets the server rebuild
 * a lost frame from the next packet instead. Stereo is only honoured when the
 * track actually carries two channels, so a mono mic costs nothing. Applied
 * to both the offer and the answer: Chrome reads the REMOTE fmtp to decide
 * whether FEC and stereo are on.
 */
export function withOpusFec(sdp: string): string {
  const pts = new Set<string>();
  for (const line of sdp.split(/\r?\n/)) {
    const m = /^a=rtpmap:(\d+) opus\/48000/i.exec(line);
    if (m) pts.add(m[1]);
  }
  if (!pts.size) return sdp;
  const wanted = ['useinbandfec=1', 'stereo=1', 'sprop-stereo=1', 'maxaveragebitrate=256000', 'maxplaybackrate=48000'];
  return sdp
    .split(/(\r?\n)/)
    .map((line) => {
      const m = /^a=fmtp:(\d+) (.*)$/.exec(line);
      if (!m || !pts.has(m[1])) return line;
      const params = m[2].split(';').map((p) => p.trim()).filter(Boolean);
      const keys = new Set(params.map((p) => p.split('=')[0]));
      for (const w of wanted) if (!keys.has(w.split('=')[0])) params.push(w);
      return `a=fmtp:${m[1]} ${params.join(';')}`;
    })
    .join('');
}

/** The least a live's line is assumed to carry, in kbit/s. */
const LINE_FLOOR_KBPS = 400;

/**
 * Keeps a live's picture up on a line that loses packets.
 *
 * The browser reads lost packets as a full line and backs off. On patchy Wi-Fi
 * that loses about one packet in five it fell under 90 kbit/s within half a
 * minute and never climbed back, so viewers got a frozen or loading picture for
 * the whole live. The floor goes in the answer, where the sender reads it.
 */
export function withLineFloor(sdp: string): string {
  const video = new Set<string>();
  for (const line of sdp.split(/\r?\n/)) {
    const m = /^a=rtpmap:(\d+) (?:H264|VP8|VP9|AV1|H265)\/90000/i.exec(line);
    if (m) video.add(m[1]);
  }
  const floor = `x-google-min-bitrate=${LINE_FLOOR_KBPS}`;
  const done = new Set<string>();
  const out = sdp.split('\r\n').map((line) => {
    const m = /^a=fmtp:(\d+) /.exec(line);
    if (!m || !video.has(m[1])) return line;
    done.add(m[1]);
    return `${line};${floor}`;
  });
  return out
    .flatMap((line) => {
      const m = /^a=rtpmap:(\d+) /.exec(line);
      return m && video.has(m[1]) && !done.has(m[1]) ? [line, `a=fmtp:${m[1]} ${floor}`] : [line];
    })
    .join('\r\n');
}

/** Cleared for this tab once a browser that lists H.264 turns out to send no picture with it. */
let h264Works = true;

/**
 * Send H.264, and nothing else where the browser has it.
 *
 * It is the only picture every viewer can play: HLS, which phones fall back to,
 * does not carry VP8 at all. Putting H.264 first was not enough, because the
 * browser moves on to the next codec in the list when its encoder stumbles,
 * and the live then went out with sound but no picture for those phones. A
 * browser without H.264 still offers what it has.
 */
export function preferH264(transceiver: Pick<RTCRtpTransceiver, 'setCodecPreferences'>): boolean {
  if (typeof RTCRtpSender.getCapabilities !== 'function') return false;
  if (typeof transceiver.setCodecPreferences !== 'function') return false;

  const codecs = RTCRtpSender.getCapabilities('video')?.codecs ?? [];
  const is = (names: RegExp) => codecs.filter((c) => names.test(c.mimeType));
  const h264 = is(/\/h264$/i);
  if (!h264.length || !h264Works) return false;

  try {
    transceiver.setCodecPreferences([...h264, ...is(/\/(rtx|red|ulpfec|flexfec.*)$/i)]);
    return true;
  } catch (e) {
    // Non-fatal: negotiation still succeeds on the browser's own ordering.
    logger.warn('setCodecPreferences failed, using default codec order', e);
    return false;
  }
}

/**
 * Keep a shared screen's frame rate when the uplink or encoder is squeezed.
 *
 * Chromium's default for a screen picture trades frames away to keep every
 * pixel sharp, which on a game or a player reads as stutter. Asking for
 * maintain-framerate makes it drop resolution instead. The bitrate ceiling is
 * set here too, because a stream that starts on the camera and switches to a
 * screen mid-live otherwise keeps the camera's default ceiling for good.
 */
export async function tuneVideoSender(
  sender: RTCRtpSender | undefined,
  source: MediaStreamTrack | null | undefined,
  encoding?: VideoEncoding,
): Promise<void> {
  if (!sender || !source || typeof sender.getParameters !== 'function') return;
  const screen = displaySurfaceOf(source) !== 'unknown' || source.contentHint === 'motion';
  if (!screen && !encoding) return;
  const apply = async (withPreference: boolean) => {
    const params = sender.getParameters() as RTCRtpSendParameters & { degradationPreference?: string };
    if (!params.encodings?.length) return;
    if (screen && withPreference) params.degradationPreference = 'maintain-framerate';
    if (encoding) {
      params.encodings[0].maxBitrate = encoding.maxBitrateKbps * 1000;
      if (encoding.maxFramerate) params.encodings[0].maxFramerate = encoding.maxFramerate;
    }
    await sender.setParameters(params);
  };
  try {
    await apply(true);
  } catch {
    // Engines that refuse the preference still take the bitrate ceiling.
    try {
      await apply(false);
    } catch (error) {
      logger.warn('Could not tune the video sender', error);
    }
  }
}

/**
 * Opens a WHIP session and starts sending `stream` to Livepeer.
 *
 * Resolves once the SDP exchange succeeds — which means the server accepted
 * the broadcast, not yet that media is flowing. Watch `onStateChange` for
 * `'live'`, which fires when the peer connection actually reaches `connected`.
 */
export async function publishToWhip({
  streamKey,
  stream,
  endpoint: endpointOverride,
  token,
  iceServers: extraIceServers,
  onStateChange,
  onHealth,
  videoEncoding,
}: PublishOptions): Promise<WhipSession> {
  if (!streamKey) throw new Error(_translateCopy('copy.19e4e514a027', { defaultValue: 'A stream key is required to go live.' }));

  const pc = new RTCPeerConnection({
    iceServers: extraIceServers?.length
      ? [...ICE_SERVERS, ...extraIceServers]
      : ICE_SERVERS,
    bundlePolicy: 'max-bundle',
  });

  let resourceUrl: string | null = null;
  let stopped = false;
  const transceivers: Partial<Record<'video' | 'audio', RTCRtpTransceiver>> = {};
  let onlyH264 = false;
  let displayPacer: DisplayFramePacer | undefined;
  let videoUpdate = Promise.resolve();

  const updateVideo = (change: () => Promise<void>) => {
    // A worker failure must not restore an old source over a newer user switch.
    const pending = videoUpdate.then(change);
    videoUpdate = pending.catch(() => undefined);
    return pending;
  };

  const prepareDisplayVideo = (source: MediaStreamTrack) => {
    const pacer = paceDisplayFrames(source, () => {
      void updateVideo(async () => {
        if (stopped || !pacer || displayPacer !== pacer) return;
        try {
          await transceivers.video?.sender.replaceTrack(source);
          if (displayPacer === pacer) displayPacer = undefined;
          pacer.stop();
          logger.warn('Screen frame worker stopped; using the display capture directly');
        } catch (error) {
          logger.warn('Could not restore direct display capture', error);
        }
      });
    });
    return pacer;
  };

  const replaceTrack = async (
    kind: 'video' | 'audio',
    track: MediaStreamTrack | null
  ): Promise<void> => {
    if (stopped) return;
    const sender = transceivers[kind]?.sender;
    if (!sender) return;
    if (kind === 'audio') {
      await sender.replaceTrack(track);
      return;
    }
    await updateVideo(async () => {
      if (stopped) return;
      let nextPacer = track ? prepareDisplayVideo(track) : undefined;
      try {
        await sender.replaceTrack(nextPacer?.track ?? track);
      } catch (error) {
        if (!nextPacer) throw error;
        nextPacer.stop();
        nextPacer = undefined;
        await sender.replaceTrack(track);
      }
      if (stopped) {
        nextPacer?.stop();
        return;
      }
      displayPacer?.stop();
      displayPacer = nextPacer;
      if (track && displaySurfaceOf(track) !== 'unknown') {
        await tuneVideoSender(sender, track, encodingForTrack(track));
      }
    });
  };

  const syncVideoEnabled = () => displayPacer?.syncEnabled();
  const pacedVideo = () =>
    displayPacer && displayPacer.track.readyState === 'live'
      ? { source: displayPacer.source, track: displayPacer.track }
      : null;

  const emit = (state: WhipState, detail?: string) => {
    if (stopped && state !== 'closed') return;
    onStateChange?.(state, detail);
  };

  /*
   * Outbound sampler.
   *
   * getStats reports counters that only ever climb, so every figure here is a
   * DELTA against the previous sample — a running average over a whole
   * broadcast would flatten exactly the minute-long collapse this exists to
   * catch. The first sample has nothing to subtract from and is skipped
   * rather than reported as a spike.
   */
  let healthTimer: ReturnType<typeof setInterval> | undefined;
  let previous: { at: number; videoBytes: number; audioBytes: number; frames: number; sourceFrames: number } | null =
    null;

  const audioYield = createAudioYield();

  const sampleHealth = async () => {
    if (stopped || !onHealth) return;
    let report: RTCStatsReport;
    try {
      report = await pc.getStats();
    } catch {
      return; // A closing connection refuses stats; nothing to report.
    }

    let videoBytes = 0;
    let audioBytes = 0;
    let frames = 0;
    let sourceFrames = 0;
    let codec: string | undefined;
    let limitation = '';
    let rttMs: number | null = null;
    let lineKbps: number | null = null;
    let lost: number | null = null;

    // Record<string, any> rather than a typed stats union: the shape differs
    // per browser and per stat type, and every field read here is coerced.
    report.forEach((entry: Record<string, any>) => {
      if (entry.type === 'outbound-rtp') {
        const bytes = Number(entry.bytesSent) || 0;
        if (entry.kind === 'video') {
          videoBytes += bytes;
          frames += Number(entry.framesSent) || 0;
          codec = (report.get(entry.codecId) as { mimeType?: string } | undefined)?.mimeType ?? codec;
          if (typeof entry.qualityLimitationReason === 'string') {
            limitation = entry.qualityLimitationReason;
          }
        } else if (entry.kind === 'audio') {
          audioBytes += bytes;
        }
      } else if (entry.type === 'media-source' && entry.kind === 'video') {
        sourceFrames += Number(entry.frames) || 0;
      } else if (entry.type === 'candidate-pair' && entry.state === 'succeeded') {
        const rtt = entry.currentRoundTripTime;
        if (typeof rtt === 'number') rttMs = Math.round(rtt * 1000);
        const line = entry.availableOutgoingBitrate;
        if (typeof line === 'number') lineKbps = Math.round(line / 1000);
      } else if (entry.type === 'remote-inbound-rtp' && entry.kind === 'video') {
        if (typeof entry.fractionLost === 'number') lost = Math.round(entry.fractionLost * 100);
      }
    });

    // Frames went in and not one came out: this H.264 encoder does not work.
    // The broadcaster publishes again, and this time every codec is on offer.
    if (onlyH264 && frames === 0 && sourceFrames >= H264_DEAD_FRAMES) {
      onlyH264 = false;
      h264Works = false;
      logger.warn('H.264 sent no picture, offering every codec');
      emit('failed');
      return;
    }

    const now = Date.now();
    const last = previous;
    previous = { at: now, videoBytes, audioBytes, frames, sourceFrames };
    if (!last) return;

    const seconds = (now - last.at) / 1000;
    if (seconds <= 0) return;

    const health: WhipHealth = {
      videoKbps: Math.round(((videoBytes - last.videoBytes) * 8) / seconds / 1000),
      audioKbps: Math.round(((audioBytes - last.audioBytes) * 8) / seconds / 1000),
      fps: Math.round(((frames - last.frames) / seconds) * 10) / 10,
      limitation,
      rttMs,
      lineKbps,
      lost,
      codec,
      sourceFps: Math.round(((sourceFrames - last.sourceFrames) / seconds) * 10) / 10,
    };
    const audioCeiling = audioYield(health);
    if (audioCeiling != null) void setAudioCeiling(transceivers.audio?.sender, audioCeiling);

    try {
      onHealth(health);
    } catch {
      /* a broken indicator must never end a broadcast */
    }
  };

  emit('connecting');

  const stop = async (): Promise<void> => {
    if (stopped) return;
    stopped = true;
    clearInterval(healthTimer);
    displayPacer?.stop();
    displayPacer = undefined;

    // Close the peer connection first: it stops media immediately even if the
    // DELETE is slow or the network has already gone away.
    try {
      pc.close();
    } catch {
      /* already closed */
    }

    if (resourceUrl) {
      try {
        // keepalive lets the DELETE outlive a page being closed, so shutting
        // the tab ends the stream instead of stranding it until Livepeer's own
        // ingest timeout fires.
        // The camera is let go only after this, so it gets a short wait.
        await fetch(resourceUrl, { method: 'DELETE', keepalive: true, signal: AbortSignal.timeout?.(4_000) });
        logger.info('WHIP session deleted');
      } catch (e) {
        // The stream still ends server-side once ingest stops; this is tidiness.
        logger.warn('WHIP DELETE failed; Livepeer will time the session out', e);
      }
    }

    onStateChange?.('closed');
  };

  try {
    // sendonly: this is an ingest, we never want a return path.
    const videoTrack = stream.getVideoTracks()[0];
    const audioTrack = stream.getAudioTracks()[0];

    if (videoTrack) {
      displayPacer = prepareDisplayVideo(videoTrack);
      transceivers.video = pc.addTransceiver(displayPacer?.track ?? videoTrack, {
        direction: 'sendonly',
        streams: [stream],
        // Set at creation: changing the encoding list after negotiation is
        // refused, and this is the one spot every browser honours it.
        ...(videoEncoding
          ? {
              sendEncodings: [
                {
                  maxBitrate: videoEncoding.maxBitrateKbps * 1000,
                  ...(videoEncoding.maxFramerate
                    ? { maxFramerate: videoEncoding.maxFramerate }
                    : {}),
                },
              ],
            }
          : {}),
      });
      onlyH264 = preferH264(transceivers.video);
    }
    if (audioTrack) {
      transceivers.audio = pc.addTransceiver(audioTrack, {
        direction: 'sendonly',
        streams: [stream],
        sendEncodings: [{ maxBitrate: AUDIO_FULL_BPS }],
      });
    }

    if (!videoTrack && !audioTrack) {
      throw new Error(_translateCopy('copy.b74430089a1a', { defaultValue: 'No camera or microphone track to broadcast.' }));
    }

    pc.addEventListener('connectionstatechange', () => {
      switch (pc.connectionState) {
        case 'connected':
          emit('live');
          // Started here rather than at setup: before the pair is connected
          // there is nothing sent to measure, and a reconnect keeps the
          // counters it already has (they are cumulative for the session).
          if (onHealth && !healthTimer) {
            healthTimer = setInterval(() => void sampleHealth(), HEALTH_SAMPLE_MS);
          }
          break;
        case 'disconnected':
          // Often transient (a network handover on mobile). WebRTC retries ICE
          // on its own, so report it without tearing the session down.
          emit('reconnecting');
          break;
        case 'failed':
          emit('failed', _translateCopy('copy.3bda4a262f4c', { defaultValue: 'The connection to the streaming server was lost.' }));
          break;
        default:
          break;
      }
    });

    const offer = await pc.createOffer();
    await pc.setLocalDescription({ type: 'offer', sdp: withOpusFec(offer.sdp ?? '') });
    await waitForIceGathering(pc);

    const endpoint =
      endpointOverride || `${WHIP_BASE_URL.replace(/\/$/, '')}/${streamKey}`;
    logger.info('Posting WHIP offer', { endpoint });

    const response = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/sdp',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: pc.localDescription?.sdp ?? '',
      // A host the network silently drops (null-routed IP, hostile middlebox)
      // leaves this fetch pending for minutes while the UI says "Connecting…".
      // Cap it so the creator gets an error screen they can act on instead.
      signal: AbortSignal.timeout(15_000),
    });

    if (!response.ok) {
      let bodySnippet = '';
      try {
        bodySnippet = (await response.text()).slice(0, 300);
      } catch {
        /* body unreadable — the status and urls still identify the responder */
      }
      throw new WhipHttpError(
        response.status,
        endpoint,
        response.url,
        response.headers.get('content-type') || '',
        bodySnippet,
      );
    }

    const answer = await response.text();
    if (!answer.trim()) throw new Error(_translateCopy('copy.885f1ac84a0c', { defaultValue: 'Streaming server returned an empty answer.' }));

    // Resolve against response.url so a relative Location lands on the
    // regional catalyst we were redirected to, not on livepeer.studio.
    resourceUrl = resolveSessionResource(response);
    if (!resourceUrl) {
      // Without a resource URL we cannot DELETE; closing the peer connection
      // still ends the broadcast, Livepeer just reclaims it on its own timer.
      logger.warn('WHIP response had no Location header; teardown will rely on ICE timeout');
    }

    // Chrome only turns FEC and stereo on when the REMOTE fmtp asks for them,
    // so the answer gets the same parameters.
    await pc.setRemoteDescription({ type: 'answer', sdp: withLineFloor(withOpusFec(answer)) });
    logger.info('WHIP negotiation complete', { hasResource: !!resourceUrl });
    await tuneVideoSender(transceivers.video?.sender, videoTrack, videoEncoding);

    return { stop, replaceTrack, syncVideoEnabled, pacedVideo, hasAudioSender: !!transceivers.audio?.sender, loudness: () => voiceLevel(transceivers.audio?.sender) };
  } catch (error) {
    // Never leak a half-open peer connection or a live server-side session.
    await stop();
    throw error;
  }
}
