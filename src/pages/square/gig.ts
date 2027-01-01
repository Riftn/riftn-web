import { LONG } from './beat';
import { gig, type Turn } from './setlist';

/** The files run at an even rate, so many bytes for every 576 samples, and can be cut anywhere in between. */
export const RATE = 24000, FRAME = 168, SECONDS = 576 / RATE;
/** Frames unpacked at a time, about ten seconds of them, and how many more on either side, where one piece fades into the next. */
export const PIECE = 420, SPARE = 6;
const LENGTH = PIECE * SECONDS, FADE = 0.02;

/** Piece n of a file: its bytes, and the second of the file they start on. */
export function piece(file: ArrayBuffer, n: number) {
  const first = Math.max(0, n * PIECE - SPARE); return { data: file.slice(first * FRAME, ((n + 1) * PIECE + SPARE) * FRAME), from: first * SECONDS };
}

type Playing = { turn: Turn; bus: GainNode; nodes: AudioBufferSourceNode[]; zero: number; next: number; busy: boolean };

/**
 * The busker's voice and guitar. A song is fetched when somebody with their
 * sound on is near enough to hear it, about a megabyte, and unpacked ten
 * seconds at a time while it plays. That happens beside the page, not in it.
 */
export function gigs(air: BaseAudioContext, into: AudioNode, stop: AbortSignal) {
  const files = new Map<string, ArrayBuffer | null>(), ear = air.createAnalyser(), wave = new Float32Array(1024), voice = air.createBiquadFilter(), out = air.createGain();
  ear.fftSize = 1024; voice.type = 'bandpass'; voice.frequency.value = 700; voice.Q.value = 0.6; out.gain.value = 1.4; out.connect(into); out.connect(voice).connect(ear);
  let playing: Playing | null = null, failed = 0, usual = 0.05, open = 0;
  // A crowd that is there already should not ask for the next song all at once.
  const late = Math.random() * 25;
  const fetched = (file: string) => {
    if (files.has(file)) return;
    files.set(file, null);
    void fetch(`/square/busk/${file}.mp3`, { signal: stop }).then(reply => { if (!reply.ok) throw new Error(`${reply.status}`); return reply.arrayBuffer(); })
      .then(data => { if (files.has(file)) files.set(file, data); }).catch(() => { failed = performance.now(); files.delete(file); });
  };
  const hush = () => { if (!playing) return; const { nodes, bus } = playing, now = air.currentTime; bus.gain.setTargetAtTime(0, now, 0.04); for (const node of nodes) node.stop(now + 0.3); playing = null; };
  /** Unpacks one more piece and lays it behind the last one. */
  const more = (mine: Playing, file: ArrayBuffer) => {
    const n = mine.next++, { data, from } = piece(file, n), ends = mine.turn.from + mine.turn.long; if (!data.byteLength) return;
    mine.busy = true;
    void new OfflineAudioContext(1, 1, RATE).decodeAudioData(data).then(buffer => {
      mine.busy = false; if (playing !== mine) return;
      const node = air.createBufferSource(), gain = air.createGain(), now = air.currentTime, starts = n * LENGTH - (n ? FADE : 0), stops = Math.min(ends, (n + 1) * LENGTH + FADE), here = Math.max(now, mine.zero + starts), at = here - mine.zero; if (at >= stops) return;
      node.buffer = buffer; node.connect(gain).connect(mine.bus);
      // Straight in and straight out, so that two pieces always add up to one.
      const soft = n * LENGTH > mine.turn.from && at < starts + 0.001; gain.gain.setValueAtTime(soft ? 0 : 1, here); if (soft) gain.gain.linearRampToValueAtTime(1, here + 2 * FADE);
      if (stops < ends) { gain.gain.setValueAtTime(1, Math.max(here + 2 * FADE, mine.zero + stops - 2 * FADE)); gain.gain.linearRampToValueAtTime(0, Math.max(here + 2 * FADE, mine.zero + stops)); }
      node.start(here, at - from, stops - at); mine.nodes.push(node); node.onended = () => { mine.nodes = mine.nodes.filter(one => one !== node); };
    }).catch(() => { mine.busy = false; });
  };
  return {
    /** Called on every picture. near: whether his songs are worth fetching. on: whether he can be heard right now. */
    step(near: boolean, on: boolean, clock: number) {
      const { into: now, turn, next } = gig(clock);
      if (near && now > Math.min(late, LONG) && (!failed || performance.now() - failed > 15_000)) { fetched('chat'); fetched(next.file); for (const file of files.keys()) if (file !== 'chat' && file !== next.file) files.delete(file); }
      const here = air.currentTime, file = turn && files.get(turn.file);
      // A page that slept, or a clock that was put right, starts him again where he should be.
      const zero = turn ? here - (now - turn.at) - turn.from : 0; if (playing && (!on || playing.turn !== turn || Math.abs(playing.zero - zero) > 0.25)) hush();
      if (!on || !turn || !file) return;
      if (!playing) { const bus = air.createGain(), skip = now - turn.at; bus.connect(out); bus.gain.setValueAtTime(skip > 0.3 ? 0 : 1, here); bus.gain.linearRampToValueAtTime(1, here + 0.4); playing = { turn, bus, nodes: [], zero, next: Math.floor((turn.from + skip) / LENGTH), busy: false }; }
      if (!playing.busy && playing.next * LENGTH < Math.min(turn.from + turn.long, here - playing.zero + 4)) more(playing, file);
    },
    /** How wide his mouth is open, from nought to one, or null when he can't be heard. */
    mouth() {
      if (!playing) return null;
      ear.getFloatTimeDomainData(wave); let sum = 0; for (const value of wave) sum += value * value;
      const loud = Math.sqrt(sum / wave.length); usual += (Math.max(loud, 0.01) - usual) * 0.02;
      // A guitar is there all the time, so what counts is how far his voice stands out.
      open += (Math.min(1, Math.max(0, loud / usual * 0.9 - 0.4)) - open) * 0.45; return open;
    },
  };
}
