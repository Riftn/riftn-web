import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { openedVideoMuted } from '@/lib/video-preferences';

const CHOICE = 'riftn.hqSound';

function chosen() {
  try {
    const saved = localStorage.getItem(CHOICE);
    if (saved) return saved === 'on';
  } catch { /* Storage is optional. */ }
  // Someone who keeps their videos silent gets a silent HQ too.
  return !openedVideoMuted();
}

/** What makes each of the five sound like a machine: a buzz, a metal echo, and how narrow their speaker is. */
const machines = [
  { buzz: 68, mix: 0.32, echo: 0.009, ring: 0.3, low: 140, high: 9000 },
  { buzz: 0, mix: 0, echo: 0.013, ring: 0.36, low: 160, high: 11000 },
  { buzz: 41, mix: 0.28, echo: 0.006, ring: 0.42, low: 130, high: 7500 },
  { buzz: 30, mix: 0.3, echo: 0, ring: 0, low: 330, high: 4200 },
  { buzz: 0, mix: 0, echo: 0.031, ring: 0.4, low: 70, high: 8000 },
];

function machine(speaker: AudioContext, who: number, from: AudioNode, to: AudioNode) {
  const { buzz, mix, echo, ring, low, high } = machines[who];
  const floor = new BiquadFilterNode(speaker, { type: 'highpass', frequency: low });
  const roof = new BiquadFilterNode(speaker, { type: 'lowpass', frequency: high });
  from.connect(floor).connect(roof);
  const plain = new GainNode(speaker, { gain: 1 - mix });
  roof.connect(plain).connect(to);
  let wave: OscillatorNode | undefined;
  if (buzz) {
    const shaken = new GainNode(speaker, { gain: 0 }), amount = new GainNode(speaker, { gain: mix * 1.6 });
    wave = new OscillatorNode(speaker, { frequency: buzz });
    wave.connect(shaken.gain); roof.connect(shaken).connect(amount).connect(to); wave.start();
  }
  if (echo) {
    const late = new DelayNode(speaker, { delayTime: echo }), again = new GainNode(speaker, { gain: ring });
    roof.connect(late).connect(again).connect(late); again.connect(to);
  }
  return () => wave?.stop();
}

/** How far to turn a fresh recording up or down so it is as loud as the saved ones. */
function level(buffer: AudioBuffer) {
  let sum = 0, heard = 0;
  for (const value of buffer.getChannelData(0)) if (Math.abs(value) > 0.02) { sum += value * value; heard++; }
  return heard ? Math.min(2.5, Math.max(0.3, 0.112 / Math.sqrt(sum / heard))) : 1;
}

/** HQ's sound: music and the team's voices, loaded when first needed, off for good once switched off. */
export function useSound() {
  const [on, setOn] = useState(chosen);
  const allowed = useRef(on), context = useRef<AudioContext>();
  const song = useRef<{ source: AudioBufferSourceNode; level: GainNode } | null>(null);
  const voice = useRef<AudioBufferSourceNode | null>(null);
  const files = useRef(new Map<string, Promise<AudioBuffer>>());

  const hush = useCallback(() => { voice.current?.stop(); voice.current = null; }, []);
  const stop = useCallback(() => { song.current?.source.stop(); song.current = null; hush(); }, [hush]);

  useEffect(() => {
    // Browsers only allow sound after a tap or a key.
    const wake = () => {
      if (!allowed.current || !window.AudioContext) return;
      context.current ??= new AudioContext();
      if (context.current.state !== 'running') void context.current.resume().catch(() => undefined);
    };
    const hide = () => { if (document.hidden) stop(); };
    wake();
    addEventListener('pointerup', wake); addEventListener('keydown', wake);
    document.addEventListener('visibilitychange', hide);
    return () => {
      removeEventListener('pointerup', wake); removeEventListener('keydown', wake);
      document.removeEventListener('visibilitychange', hide);
      stop(); void context.current?.close(); context.current = undefined;
    };
  }, [stop]);

  /** The file, or a recording that is already here, once everything is ready to play it. */
  const ready = useCallback(async (from: string | ArrayBuffer) => {
    const speaker = context.current;
    if (!allowed.current || !speaker || document.hidden) return;
    let buffer: AudioBuffer | null;
    if (typeof from === 'string') {
      if (!files.current.has(from)) files.current.set(from, fetch(from).then(answer => {
        if (!answer.ok) throw new Error('missing');
        return answer.arrayBuffer();
      }).then(data => speaker.decodeAudioData(data)));
      buffer = await files.current.get(from)!.catch(() => { files.current.delete(from); return null; });
    } else buffer = await speaker.decodeAudioData(from.slice(0)).catch(() => null);
    if (buffer && allowed.current && speaker.state === 'running' && !document.hidden) return { speaker, buffer };
  }, []);

  const play = useCallback(async (url: string) => {
    if (song.current) return;
    const found = await ready(url);
    if (!found || song.current) return;
    const { speaker, buffer } = found;
    const source = new AudioBufferSourceNode(speaker, { buffer }), level = new GainNode(speaker, { gain: voice.current ? 0.2 : 0.5 });
    source.connect(level).connect(speaker.destination);
    source.onended = () => { if (song.current?.source === source) song.current = null; };
    song.current = { source, level }; source.start();
  }, [ready]);

  /** One of the team speaks. `begin` gets the length just as it starts, and the promise ends with the line. */
  const say = useCallback(async (who: number, from: string | ArrayBuffer, begin?: (seconds: number) => void) => {
    const found = await ready(from);
    if (!found) return false;
    hush();
    const { speaker, buffer } = found;
    const source = new AudioBufferSourceNode(speaker, { buffer });
    const volume = new GainNode(speaker, { gain: typeof from === 'string' ? 1 : level(buffer) });
    const done = machine(speaker, who, source.connect(volume), speaker.destination);
    // The music steps back while someone talks.
    song.current?.level.gain.setTargetAtTime(0.2, speaker.currentTime, 0.08);
    voice.current = source; begin?.(buffer.duration);
    return new Promise<boolean>(end => {
      source.onended = () => {
        done();
        const last = voice.current === source;
        if (last) voice.current = null;
        if (!voice.current) song.current?.level.gain.setTargetAtTime(0.5, speaker.currentTime, 0.25);
        end(last);
      };
      source.start();
    });
  }, [hush, ready]);

  const toggle = useCallback(() => {
    const next = !allowed.current;
    allowed.current = next; setOn(next);
    try { localStorage.setItem(CHOICE, next ? 'on' : 'off'); } catch { /* This visit only. */ }
    if (!next) stop();
  }, [stop]);
  return useMemo(() => ({ on, toggle, play, say, hush }), [on, toggle, play, say, hush]);
}
