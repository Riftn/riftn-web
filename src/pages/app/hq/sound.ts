import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { openedVideoMuted } from '@/lib/video-preferences';
import { away } from './away';
import { deskSounds, type Heard, type Voice } from './desk-sounds';
import { wireless } from './radio';

const CHOICE = 'riftn.hqSound';

function chosen() {
  try {
    const saved = localStorage.getItem(CHOICE);
    if (saved) return saved === 'on';
  } catch { /* Storage is optional. */ }
  // Someone who keeps their videos silent gets a silent HQ too.
  return !openedVideoMuted();
}

/** What makes each of them sound like a machine: a hint of buzz, a hint of metal, and how narrow their speaker is. */
const machines = [
  { buzz: 68, mix: 0.07, echo: 0.009, ring: 0.1, low: 110, high: 6800 },
  { buzz: 0, mix: 0, echo: 0.013, ring: 0.12, low: 120, high: 7500 },
  { buzz: 41, mix: 0.06, echo: 0.006, ring: 0.12, low: 100, high: 6500 },
  { buzz: 30, mix: 0.06, echo: 0, ring: 0, low: 180, high: 5500 },
  { buzz: 0, mix: 0, echo: 0.031, ring: 0.12, low: 70, high: 6500 },
  { buzz: 0, mix: 0, echo: 0.01, ring: 0.1, low: 90, high: 6800 },
];

function machine(speaker: AudioContext, who: number, from: AudioNode, to: AudioNode) {
  const { buzz, mix, echo, ring, low, high } = machines[who];
  const floor = new BiquadFilterNode(speaker, { type: 'highpass', frequency: low });
  const roof = new BiquadFilterNode(speaker, { type: 'lowpass', frequency: high });
  // The part of a voice that tires the ear, turned down a little.
  const soft = new BiquadFilterNode(speaker, { type: 'peaking', frequency: 3400, Q: 0.8, gain: -4 });
  from.connect(floor).connect(roof).connect(soft);
  const plain = new GainNode(speaker, { gain: 1 - mix });
  soft.connect(plain).connect(to);
  let wave: OscillatorNode | undefined;
  if (buzz) {
    const shaken = new GainNode(speaker, { gain: 0 }), amount = new GainNode(speaker, { gain: mix * 1.6 });
    wave = new OscillatorNode(speaker, { frequency: buzz });
    wave.connect(shaken.gain); soft.connect(shaken).connect(amount).connect(to); wave.start();
  }
  if (echo) {
    const late = new DelayNode(speaker, { delayTime: echo }), again = new GainNode(speaker, { gain: ring });
    soft.connect(late).connect(again).connect(late); again.connect(to);
  }
  return () => wave?.stop();
}

/** What the closed door lets through: the low part of everything, and less of it. */
const DOOR = { muffled: 600, clear: 20000, soft: 0.6, seconds: 1.1 };

const fetched = async (url: string, kept: Map<string, ArrayBuffer>) => {
  const here = kept.get(url);
  if (here) return here.slice(0);
  const answer = await fetch(url);
  if (!answer.ok) throw new Error('missing');
  return answer.arrayBuffer();
};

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
  /** Whoever is talking. Each of them has one mouth, and they can all talk at once. */
  const talking = useRef(new Map<number, { source: AudioBufferSourceNode; reach: GainNode; side: StereoPannerNode }>());
  const ears = useRef<{ voices: Voice[]; front: number }>({ voices: [], front: -1 });
  const files = useRef(new Map<string, Promise<AudioBuffer>>()), kept = useRef(new Map<string, ArrayBuffer>());
  const room = useRef<ReturnType<typeof deskSounds> | null>(null), carols = useRef<ReturnType<typeof wireless> | null>(null);
  /** The television, and how it reaches you. */
  const screen = useRef<{ video: HTMLVideoElement; level?: GainNode; side?: StereoPannerNode; reach: Voice } | null>(null);
  const siren = useRef<{ level: GainNode; stop: () => void } | null>(null);

  /** Everything you hear comes through the door. Until you are in, that is all you get of them. */
  const inside = useRef(false), door = useRef<{ speaker: AudioContext; wood: BiquadFilterNode; level: GainNode }>();
  const way = useCallback((speaker: AudioContext) => {
    if (door.current?.speaker !== speaker) {
      const wood = new BiquadFilterNode(speaker, { type: 'lowpass', Q: 0.5, frequency: inside.current ? DOOR.clear : DOOR.muffled }), level = new GainNode(speaker, { gain: inside.current ? 1 : DOOR.soft });
      wood.connect(level).connect(speaker.destination);
      door.current = { speaker, wood, level };
    }
    return door.current.wood;
  }, []);
  /** The door opens, and the sound clears with it. */
  const open = useCallback(() => {
    if (inside.current) return;
    inside.current = true;
    const { speaker, wood, level } = door.current ?? {};
    if (!speaker || !wood || !level) return;
    const now = speaker.currentTime;
    wood.frequency.setValueAtTime(DOOR.muffled, now); wood.frequency.exponentialRampToValueAtTime(DOOR.clear, now + DOOR.seconds);
    level.gain.setValueAtTime(DOOR.soft, now); level.gain.linearRampToValueAtTime(1, now + DOOR.seconds);
  }, []);

  const hush = useCallback((who?: number) => {
    for (const [each, { source }] of [...talking.current]) if (who === undefined || each === who) { talking.current.delete(each); source.stop(); }
  }, []);
  /** Everyone further off is quieter. While you are with someone they are easy to hear, and the rest is in the background. */
  const reachOf = useCallback((who: number) => {
    const { voices, front } = ears.current, { loud, side } = voices[who] ?? { loud: 1, side: 0 };
    return { loud: who === front ? Math.max(0.9, loud) : front >= 0 ? loud * 0.35 : loud, side };
  }, []);
  /** Gives way to voices, and all the more to a party or a siren. Before there is any sound at all it is silent. */
  const tune = useCallback(() => {
    const set = screen.current, speaker = context.current;
    if (!set) return;
    if (speaker && allowed.current && !set.level) {
      try {
        const level = set.level = new GainNode(speaker, { gain: 0 }), side = set.side = new StereoPannerNode(speaker);
        speaker.createMediaElementSource(set.video).connect(level).connect(side).connect(way(speaker));
        set.video.volume = 1;
      } catch { set.level = undefined; }
    }
    const { loud, side } = set.reach, give = siren.current ? 0.05 : song.current ? 0.08 : talking.current.size ? 0.4 : 1;
    if (set.level && speaker) { set.level.gain.setTargetAtTime(allowed.current ? loud * give : 0, speaker.currentTime, 0.2); set.side!.pan.setTargetAtTime(side, speaker.currentTime, 0.2); }
    else set.video.volume = allowed.current ? loud * give : 0;
  }, [way]);
  /** Lets a film be heard from where it is on the wall. Call what comes back when it is over. */
  const film = useCallback((video: HTMLVideoElement) => {
    screen.current = { video, reach: { loud: 0.03, side: 0 } }; tune();
    return () => { screen.current?.level?.disconnect(); if (screen.current?.video === video) screen.current = null; };
  }, [tune]);
  const quiet = useCallback(() => { siren.current?.stop(); siren.current = null; }, []);
  const stop = useCallback(() => { song.current?.source.stop(); song.current = null; quiet(); hush(); room.current?.stop(); room.current = null; carols.current?.stop(); carols.current = null; }, [hush, quiet]);

  useEffect(() => {
    // Browsers only allow sound after a tap or a key.
    const wake = () => {
      if (!allowed.current || !window.AudioContext) return;
      context.current ??= new AudioContext();
      if (context.current.state !== 'running') void context.current.resume().catch(() => undefined);
    };
    const hide = () => { if (away()) stop(); };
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
    if (!allowed.current || !speaker || away()) return;
    let buffer: AudioBuffer | null;
    if (typeof from === 'string') {
      if (!files.current.has(from)) files.current.set(from, fetched(from, kept.current).then(data => speaker.decodeAudioData(data)));
      buffer = await files.current.get(from)!.catch(() => { files.current.delete(from); return null; });
    } else buffer = await speaker.decodeAudioData(from.slice(0)).catch(() => null);
    // The browser put the sound to sleep: after a nap of the computer it only takes asking.
    if (speaker.state !== 'running') await Promise.race([speaker.resume().catch(() => undefined), new Promise(done => setTimeout(done, 500))]);
    if (buffer && allowed.current && speaker.state === 'running' && !away()) return { speaker, buffer };
  }, []);

  const play = useCallback(async (url: string) => {
    if (song.current) return;
    const asked = performance.now();
    const found = await ready(url);
    if (!found || song.current) return;
    const { speaker, buffer } = found;
    const source = new AudioBufferSourceNode(speaker, { buffer }), level = new GainNode(speaker, { gain: talking.current.size ? 0.2 : 0.5 });
    source.connect(level).connect(way(speaker));
    source.onended = () => { if (song.current?.source === source) song.current = null; };
    song.current = { source, level };
    // The party did not wait for the download, so the song joins it where it is now.
    source.start(0, Math.min(buffer.duration, (performance.now() - asked) / 1000));
  }, [ready, way]);

  /** Fetches recordings before they are needed, for when there may be nowhere left to fetch them from. */
  const keep = useCallback(async (urls: string[]) => {
    for (const url of urls) {
      if (!allowed.current) return;
      if (!kept.current.has(url)) await fetched(url, kept.current).then(data => kept.current.set(url, data)).catch(() => undefined);
    }
  }, []);

  /** A low wail that rises and falls, loud for a moment and then further away. True once it is running. */
  const wail = useCallback(() => {
    const speaker = context.current;
    if (siren.current) return true;
    if (!allowed.current || !speaker || speaker.state !== 'running' || away()) return false;
    const now = speaker.currentTime, level = new GainNode(speaker, { gain: 0 }), soft = new BiquadFilterNode(speaker, { type: 'lowpass', frequency: 1100 });
    const sweep = new OscillatorNode(speaker, { type: 'sine', frequency: 0.28 }), depth = new GainNode(speaker, { gain: 170 });
    const tones = [470, 474].map(frequency => new OscillatorNode(speaker, { type: 'sawtooth', frequency }));
    for (const tone of tones) { sweep.connect(depth).connect(tone.frequency); tone.connect(soft); }
    soft.connect(level).connect(way(speaker));
    level.gain.setTargetAtTime(0.055, now, 0.5); level.gain.setTargetAtTime(0.016, now + 9, 2.5);
    for (const each of [sweep, ...tones]) each.start();
    siren.current = { level, stop() { level.gain.cancelScheduledValues(0); level.gain.setTargetAtTime(0, speaker.currentTime, 0.25); for (const each of [sweep, ...tones]) each.stop(speaker.currentTime + 1.5); } };
    return true;
  }, [way]);

  /** One of the team speaks, from where they are, and never over themselves. `begin` gets the length just as it starts, and the promise ends with the line. */
  const say = useCallback(async (who: number, from: string | ArrayBuffer, begin?: (seconds: number) => void) => {
    const found = await ready(from);
    if (!found) return false;
    hush(who);
    const { speaker, buffer } = found, { loud, side } = reachOf(who);
    const source = new AudioBufferSourceNode(speaker, { buffer });
    const volume = new GainNode(speaker, { gain: typeof from === 'string' && from.startsWith('/') ? 1 : level(buffer) });
    const reach = new GainNode(speaker, { gain: loud }), place = new StereoPannerNode(speaker, { pan: side });
    place.connect(reach).connect(way(speaker));
    const done = machine(speaker, who, source.connect(volume), place);
    // The music steps back while someone talks.
    song.current?.level.gain.setTargetAtTime(0.2, speaker.currentTime, 0.08);
    talking.current.set(who, { source, reach, side: place }); begin?.(buffer.duration);
    return new Promise<boolean>(end => {
      source.onended = () => {
        done();
        // Let the last of an echo out before the way to the speakers closes.
        setTimeout(() => reach.disconnect(), 400);
        const last = talking.current.get(who)?.source === source;
        if (last) talking.current.delete(who);
        if (!talking.current.size) song.current?.level.gain.setTargetAtTime(0.5, speaker.currentTime, 0.25);
        end(last);
      };
      source.start();
    });
  }, [hush, reachOf, ready, way]);

  /** The computers and the voices around you, from where you are, and whose conversation you are in. Call it a few times a second. */
  const around = useCallback((heard: Heard[], voices: Voice[], front: number, tv?: Voice, radio?: Voice) => {
    if (screen.current && tv) { screen.current.reach = tv; tune(); }
    const speaker = context.current;
    ears.current = { voices, front };
    if (speaker) for (const [who, { reach, side }] of talking.current) {
      const now = reachOf(who);
      reach.gain.setTargetAtTime(now.loud, speaker.currentTime, 0.12); side.pan.setTargetAtTime(now.side, speaker.currentTime, 0.12);
    }
    if (!allowed.current || !speaker || speaker.state !== 'running' || away()) return;
    room.current ??= deskSounds(speaker, way(speaker));
    // Without a picture there is no one walking past the desks.
    room.current.from(heard, document.hidden ? 0 : siren.current ? 0.3 : song.current ? 0.35 : talking.current.size ? 0.55 : 1);
    if (!radio) return;
    if (radio.loud) carols.current ??= wireless(speaker, way(speaker));
    carols.current?.from(radio, siren.current || song.current ? 0 : talking.current.size || front >= 0 ? 0.3 : 1);
  }, [reachOf, tune, way]);
  const tap = useCallback((who: number) => room.current?.tap(who), []);

  const toggle = useCallback(() => {
    const next = !allowed.current;
    allowed.current = next; setOn(next);
    try { localStorage.setItem(CHOICE, next ? 'on' : 'off'); } catch { /* This visit only. */ }
    if (!next) stop();
    tune();
  }, [stop, tune]);
  return useMemo(() => ({ on, toggle, play, say, hush, keep, wail, quiet, around, tap, film, open }), [on, toggle, play, say, hush, keep, wail, quiet, around, tap, film, open]);
}
