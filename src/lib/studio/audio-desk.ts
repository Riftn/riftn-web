/**
 * Audio desk
 * ==========
 * One mixer for everything a browser broadcast sends as sound: the mic (after
 * the voice-effect graph), the game or tab audio a screen share or capture
 * card brings, and a video clip the creator plays on stream. Each has its own
 * volume, mute and level meter, the mic gets a noise gate, and a limiter on
 * the master stops a loud moment clipping for everyone watching.
 *
 * The output track never changes hands. Before this, every screen-share
 * transition built a fresh two-input mix and swapped it onto the sender, and a
 * broadcast that started silent could never grow sound later (WHIP only has
 * the senders it opened with). Inputs now come and go behind a track that was
 * on the sender from the first frame.
 *
 * Inputs are borrowed, never owned: closing the desk leaves the mic, the
 * share and the clip running.
 */
import { createLogger } from '@/lib/logger';
import { tuneDisplayAudio } from '@/lib/livepeer/display-capture';
import { keepAudioRunning } from './keep-audio-running';

const logger = createLogger('AudioDesk');

/** `music` is a second shared tab, for sound that is not on the screen being shown. */
export type DeskChannel = 'mic' | 'game' | 'music' | 'clip';
export const DESK_CHANNELS: readonly DeskChannel[] = ['mic', 'game', 'music', 'clip'];

/** How hard the gate closes on the mic between words. */
export type GateStrength = 'off' | 'low' | 'high';

/** dBFS below which the gate closes, per strength. */
export const GATE_THRESHOLD_DB: Record<GateStrength, number> = { off: -100, low: -55, high: -42 };

export const MAX_VOLUME = 2;

export interface AudioDesk {
  /** The mixed sound, for the sender. Stable for the desk's life. */
  track: MediaStreamTrack;
  setInput: (channel: DeskChannel, track: MediaStreamTrack | null) => void;
  /** A <video> whose sound is the clip channel (a file has no track to borrow everywhere). */
  setClipElement: (element: HTMLMediaElement | null) => void;
  /** 0 – MAX_VOLUME; 1 is unchanged. */
  setVolume: (channel: DeskChannel, volume: number) => void;
  setMuted: (channel: DeskChannel, muted: boolean) => void;
  /** The loudest peak (0 – 1) the channel may send, or null for no limit of its own. */
  setCeiling: (channel: DeskChannel, ceiling: number | null) => void;
  setGate: (strength: GateStrength) => void;
  gateSupported: () => boolean;
  /** Peak level 0–1 of what the channel is sending right now, for meters. */
  level: (channel: DeskChannel) => number;
  hasInput: (channel: DeskChannel) => boolean;
  /** Plays a sound to viewers and in the creator's own ears, mic or no mic. Resolves when it ends. */
  playSound: (sound: Blob) => Promise<void>;
  stopSound: () => void;
  resume: () => Promise<void>;
  /** Joins the channel's track to the mix afresh, for one that went silent while still live. */
  rejoin: (channel: DeskChannel) => void;
  /** 'running' unless the browser has stopped the mix. */
  state: () => string;
  close: () => void;
}

export function clampVolume(volume: number): number {
  if (!Number.isFinite(volume)) return 1;
  return Math.min(MAX_VOLUME, Math.max(0, volume));
}

/**
 * The gate, as an AudioWorklet so it runs on the audio thread. It follows the
 * signal's peak with a fast attack and a slow release and ramps its gain
 * rather than switching it, so words are not clipped at the edges and the
 * room tone between them fades instead of chopping.
 */
const WORKLET_SOURCE = `
class DehubGate extends AudioWorkletProcessor {
  static get parameterDescriptors() {
    return [{ name: 'threshold', defaultValue: -100, minValue: -100, maxValue: 0 }];
  }
  constructor() { super(); this.env = 0; this.gain = 1; this.hold = 0; }
  process(inputs, outputs, parameters) {
    const input = inputs[0];
    const output = outputs[0];
    if (!input || !input.length) return true;
    const threshold = Math.pow(10, parameters.threshold[0] / 20);
    const open = parameters.threshold[0] <= -99;
    const frames = input[0].length;
    for (let i = 0; i < frames; i++) {
      let peak = 0;
      for (let c = 0; c < input.length; c++) {
        const v = Math.abs(input[c][i]);
        if (v > peak) peak = v;
      }
      this.env = peak > this.env ? peak : this.env * 0.9997;
      if (open || this.env > threshold) { this.hold = 4800; }
      else if (this.hold > 0) { this.hold--; }
      const target = this.hold > 0 ? 1 : 0;
      this.gain += (target - this.gain) * (target > this.gain ? 0.01 : 0.0008);
      for (let c = 0; c < output.length; c++) {
        output[c][i] = (input[c] ? input[c][i] : input[0][i]) * this.gain;
      }
    }
    return true;
  }
}
registerProcessor('dehub-gate', DehubGate);

class LivePeakLimiter extends AudioWorkletProcessor {
  constructor() {
    super();
    this.gain = 1;
    this.recovery = 1 / (sampleRate * 0.015);
  }
  process(inputs, outputs) {
    const left = inputs[0]?.[0];
    const right = inputs[0]?.[1] ?? left;
    const [outLeft, outRight] = outputs[0];
    if (!left) return true;
    for (let i = 0; i < left.length; i++) {
      const peak = Math.max(Math.abs(left[i]), Math.abs(right[i]));
      this.gain = Math.min(1, this.gain + this.recovery, peak > 1 ? 1 / peak : 1);
      outLeft[i] = left[i] * this.gain;
      outRight[i] = right[i] * this.gain;
    }
    return true;
  }
}
registerProcessor('riftn-live-peak-limiter', LivePeakLimiter);

// Holds one channel under a ceiling. It looks 5 ms ahead, so the gain is
// already down when a beat lands, and lets go over about a quarter of a
// second, so bass is turned down rather than distorted.
class LiveCeiling extends AudioWorkletProcessor {
  static get parameterDescriptors() {
    return [{ name: 'ceiling', defaultValue: 100, minValue: 0.01, maxValue: 100, automationRate: 'k-rate' }];
  }
  constructor() {
    super();
    this.size = Math.max(1, Math.round(sampleRate * 0.005));
    this.audio = [new Float32Array(this.size), new Float32Array(this.size)];
    this.gains = new Float32Array(this.size).fill(1);
    // Smallest gain asked for in the window: a queue of falling candidates.
    this.lowGain = new Float64Array(this.size + 1);
    this.lowAt = new Float64Array(this.size + 1);
    this.head = 0;
    this.count = 0;
    this.sum = this.size;
    this.held = 1;
    this.at = 0;
    this.release = 1 - Math.exp(-1 / (sampleRate * 0.08));
  }
  process(inputs, outputs, parameters) {
    const left = inputs[0]?.[0];
    const right = inputs[0]?.[1] ?? left;
    const [outLeft, outRight] = outputs[0];
    const ceiling = parameters.ceiling[0];
    const size = this.size;
    const room = size + 1;
    for (let i = 0; i < outLeft.length; i++) {
      const l = left ? left[i] : 0;
      const r = right ? right[i] : 0;
      const peak = Math.max(Math.abs(l), Math.abs(r));
      const wanted = peak > ceiling ? ceiling / peak : 1;
      while (this.count && this.lowGain[(this.head + this.count - 1) % room] >= wanted) this.count--;
      const tail = (this.head + this.count) % room;
      this.lowGain[tail] = wanted;
      this.lowAt[tail] = this.at;
      this.count++;
      if (this.lowAt[this.head] <= this.at - size) { this.head = (this.head + 1) % room; this.count--; }
      this.held = Math.min(this.lowGain[this.head], this.held + (1 - this.held) * this.release);
      const slot = this.at % size;
      this.sum += this.held - this.gains[slot];
      this.gains[slot] = this.held;
      const next = (slot + 1) % size;
      this.audio[0][slot] = l;
      this.audio[1][slot] = r;
      const gain = Math.min(1, this.sum / size);
      outLeft[i] = this.audio[0][next] * gain;
      outRight[i] = this.audio[1][next] * gain;
      this.at++;
    }
    return true;
  }
}
registerProcessor('riftn-live-ceiling', LiveCeiling);
`;

interface Strip {
  gain: GainNode;
  /** Holds the channel under its ceiling; null where worklets are missing. */
  keeper: AudioWorkletNode | null;
  ceiling: number | null;
  analyser: AnalyserNode;
  buffer: Float32Array;
  source: AudioNode | null;
  track: MediaStreamTrack | null;
  volume: number;
  muted: boolean;
}

export async function createAudioDesk(): Promise<AudioDesk> {
  const Ctor =
    window.AudioContext ??
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) throw new Error('Web Audio is unavailable');

  // Default latency, and kept running. The larger 'playback' buffers went
  // silent in Chromium whenever the creator left the tab or window mid-share,
  // and a suspended context was never resumed.
  const ctx = new Ctor();
  keepAudioRunning(ctx);
  const destination = ctx.createMediaStreamDestination();

  // The gate sits on the mic strip only: game audio and clips are music, and
  // gating music is how it ends up stuttering.
  let gate: AudioWorkletNode | null = null;
  let limiter: AudioNode | null = null;
  let worklets = false;
  try {
    if (ctx.audioWorklet) {
      const url = URL.createObjectURL(new Blob([WORKLET_SOURCE], { type: 'text/javascript' }));
      try {
        await ctx.audioWorklet.addModule(url);
      } finally {
        URL.revokeObjectURL(url);
      }
      gate = new AudioWorkletNode(ctx, 'dehub-gate', { channelCountMode: 'max' });
      // Apply one gain to both channels, and only when the sum would clip.
      // A normalised music track at unity gain passes through unchanged.
      limiter = new AudioWorkletNode(ctx, 'riftn-live-peak-limiter', { outputChannelCount: [2] });
      worklets = true;
    }
  } catch (error) {
    logger.warn('Audio desk worklets unavailable', error);
  }
  if (!limiter) {
    const compressor = ctx.createDynamicsCompressor();
    compressor.threshold.value = 0;
    compressor.knee.value = 0;
    compressor.ratio.value = 20;
    compressor.attack.value = 0.003;
    compressor.release.value = 0.015;
    limiter = compressor;
  }
  limiter.connect(destination);

  const strips = {} as Record<DeskChannel, Strip>;
  for (const channel of DESK_CHANNELS) {
    const gain = ctx.createGain();
    const analyser = ctx.createAnalyser();
    analyser.fftSize = 512;
    // Always in the path, idle until a ceiling is set: putting it in and out
    // would click and shift this channel against the others.
    const keeper = worklets ? new AudioWorkletNode(ctx, 'riftn-live-ceiling', { outputChannelCount: [2] }) : null;
    const out: AudioNode = keeper ?? gain;
    if (keeper) gain.connect(keeper);
    out.connect(analyser);
    out.connect(limiter);
    strips[channel] = {
      gain,
      keeper,
      ceiling: null,
      analyser,
      buffer: new Float32Array(analyser.fftSize),
      source: null,
      track: null,
      volume: 1,
      muted: false,
    };
  }
  // mic → gate → strip gain. Without a gate the mic feeds the strip directly.
  const micInput: AudioNode = gate ?? strips.mic.gain;
  if (gate) gate.connect(strips.mic.gain);

  const applyGain = (channel: DeskChannel) => {
    const strip = strips[channel];
    // Without the worklet the slider itself is held: sound never peaks past
    // full scale, so a gain at the ceiling cannot send more than the ceiling.
    const volume = strip.keeper || strip.ceiling === null ? strip.volume : Math.min(strip.volume, strip.ceiling);
    const value = strip.muted ? 0 : volume;
    // A short ramp: a hard step clicks.
    strip.gain.gain.setTargetAtTime(value, ctx.currentTime, 0.02);
  };

  const detach = (channel: DeskChannel) => {
    const strip = strips[channel];
    try {
      strip.source?.disconnect();
    } catch {
      /* already gone */
    }
    strip.source = null;
    strip.track = null;
  };

  let stopSound: (() => void) | null = null;

  const clipElements = new WeakMap<HTMLMediaElement, MediaElementAudioSourceNode>();

  // Built after an await rather than inside a click, so the autoplay policy
  // can hand back a suspended context — which emits pure silence.
  void ctx.resume().catch(() => undefined);

  const track = destination.stream.getAudioTracks()[0];
  if (!track) {
    void ctx.close().catch(() => undefined);
    throw new Error('The audio desk produced no track');
  }
  tuneDisplayAudio(track);

  return {
    track,
    setInput: (channel, input) => {
      if (strips[channel].track === input) return;
      const node = input ? ctx.createMediaStreamSource(new MediaStream([input])) : null;
      node?.connect(channel === 'mic' ? micInput : strips[channel].gain);
      // Keep the working input if creating or connecting its replacement fails.
      detach(channel);
      strips[channel].source = node;
      strips[channel].track = input;
    },
    setClipElement: (element) => {
      detach('clip');
      if (!element) return;
      // An element can only ever be given one source node, so it is cached.
      let node = clipElements.get(element);
      if (!node) {
        node = ctx.createMediaElementSource(element);
        clipElements.set(element, node);
      }
      node.connect(strips.clip.gain);
      strips.clip.source = node;
    },
    setVolume: (channel, volume) => {
      strips[channel].volume = clampVolume(volume);
      applyGain(channel);
    },
    setMuted: (channel, muted) => {
      strips[channel].muted = muted;
      applyGain(channel);
    },
    setCeiling: (channel, ceiling) => {
      const strip = strips[channel];
      if (strip.ceiling === ceiling) return;
      strip.ceiling = ceiling;
      if (strip.keeper) strip.keeper.parameters.get('ceiling')?.setValueAtTime(ceiling ?? 100, ctx.currentTime);
      else applyGain(channel);
    },
    setGate: (strength) => {
      gate?.parameters.get('threshold')?.setValueAtTime(GATE_THRESHOLD_DB[strength], ctx.currentTime);
    },
    gateSupported: () => Boolean(gate),
    level: (channel) => {
      const strip = strips[channel];
      if (!strip.source) return 0;
      strip.analyser.getFloatTimeDomainData(strip.buffer as Float32Array<ArrayBuffer>);
      let peak = 0;
      for (let i = 0; i < strip.buffer.length; i++) {
        const v = Math.abs(strip.buffer[i]);
        if (v > peak) peak = v;
      }
      return Math.min(1, peak);
    },
    hasInput: (channel) => Boolean(strips[channel].source),
    playSound: async (sound) => {
      await ctx.resume().catch(() => undefined);
      const source = ctx.createBufferSource();
      source.buffer = await ctx.decodeAudioData(await sound.arrayBuffer());
      const level = ctx.createGain();
      const ears = ctx.createGain();
      ears.gain.value = 0.9;
      source.connect(level);
      level.connect(limiter as AudioNode);
      level.connect(ears);
      ears.connect(ctx.destination);
      await new Promise<void>((resolve) => {
        const stop = () => {
          // A short fade: a hard stop clicks.
          level.gain.setTargetAtTime(0, ctx.currentTime, 0.01);
          source.stop(ctx.currentTime + 0.05);
        };
        source.onended = () => {
          if (stopSound === stop) stopSound = null;
          source.disconnect();
          level.disconnect();
          ears.disconnect();
          resolve();
        };
        stopSound = stop;
        source.start();
      });
    },
    stopSound: () => stopSound?.(),
    resume: () => ctx.resume().catch(() => undefined),
    rejoin: (channel) => {
      const input = strips[channel].track;
      if (!input || input.readyState !== 'live') return;
      const node = ctx.createMediaStreamSource(new MediaStream([input]));
      node.connect(channel === 'mic' ? micInput : strips[channel].gain);
      detach(channel);
      strips[channel].source = node;
      strips[channel].track = input;
    },
    state: () => ctx.state,
    close: () => {
      DESK_CHANNELS.forEach(detach);
      track.stop();
      void ctx.close().catch(() => undefined);
    },
  };
}
