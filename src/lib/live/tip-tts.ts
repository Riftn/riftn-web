/**
 * Tip-to-speech on a live stream
 * ==============================
 * A gift can carry a line of text, and this is what reads it out loud over the
 * stream for everybody watching.
 *
 * **It is the viewer's own browser that speaks, not the broadcast.** Nothing is
 * mixed into the video: the words ride the `streamer.tip` socket broadcast that
 * already reaches every socket in the stream's room, and each client synthesises
 * the same sentence locally. So the room hears it within a second of the tip
 * landing, ahead of the ~10s HLS buffer, and the host hears it too, which is
 * what puts it into an OBS capture of desktop audio if they want it.
 *
 * The voice is the device's own, the same one dubbed videos speak with
 * (dub-preference.ts picks it). It costs nothing per tip, needs no download,
 * and sounds like a person rather than a speak-and-spell. A browser with no
 * speech engine or no voice for the language stays silent; the celebration and
 * the on-screen text still play.
 *
 * A sender can record the line themselves. Their clip then takes the reading's
 * place in the same queue, under the same switches, and the typed words are
 * only spoken if the clip will not play.
 */
import { loadVoices, pickVoice, primeSpeech, synth } from '@/hooks/dub-preference';
import { tipVoiceUrl } from '@/lib/live/tip-voice';

/**
 * Long enough for a real message, short enough that one tip cannot hold the
 * stream's audio hostage. At a normal speaking pace this caps a single reading
 * at roughly 15 seconds.
 */
export const MAX_TTS_CHARS = 200;

/**
 * Never queue more than this. A stream taking gifts faster than it can read
 * them would otherwise build a backlog that plays out minutes after the tips
 * landed. Past the cap the oldest waiting message is dropped, because the
 * newest tip is the one the room is currently looking at.
 */
const MAX_QUEUE = 5;

/**
 * Strip a tip message down to something worth speaking aloud.
 *
 * URLs go because a speech engine reads them letter by letter, and a link is
 * thirty seconds of "aitch tee tee pee colon slash slash". Control characters and
 * runs of punctuation go because they are how you make the synthesiser stutter
 * for a minute on a two-word message.
 */
export function sanitiseTtsText(raw: string | undefined | null): string {
  if (!raw) return '';
  return raw
    .replace(/https?:\/\/\S+/gi, ' ')
    .replace(/\p{C}/gu, ' ')
    .replace(/[^\p{L}\p{N}\s.,!?'-]/gu, ' ')
    .replace(/([.,!?'-])\1{2,}/g, '$1')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, MAX_TTS_CHARS);
}

const SCRIPT_LANGS: [RegExp, string][] = [
  [/\p{Script=Hangul}/u, 'ko'],
  [/[\p{Script=Hiragana}\p{Script=Katakana}]/u, 'ja'],
  [/\p{Script=Han}/u, 'zh'],
  [/\p{Script=Cyrillic}/u, 'ru'],
  [/\p{Script=Arabic}/u, 'ar'],
  [/\p{Script=Hebrew}/u, 'he'],
  [/\p{Script=Greek}/u, 'el'],
  [/\p{Script=Devanagari}/u, 'hi'],
  [/\p{Script=Thai}/u, 'th'],
];
const SCRIPT_OF_LANG: Record<string, string> = {
  ko: 'ko', ja: 'ja', zh: 'zh', yue: 'zh', ru: 'ru', uk: 'ru', bg: 'ru', sr: 'ru', kk: 'ru', mn: 'ru',
  ar: 'ar', fa: 'ar', ur: 'ar', ps: 'ar', he: 'he', iw: 'he', yi: 'he', el: 'el', hi: 'hi', mr: 'hi', ne: 'hi', th: 'th',
};

/**
 * Which language to read a message in.
 *
 * A tip is not translated, so it is read in the language it was written in.
 * The script decides that for anything non-Latin. Latin text is read in the
 * viewer's language when that is itself a Latin-script one (a Spanish viewer
 * most likely got a Spanish tip), and in English otherwise, rather than a
 * Russian voice spelling out English words.
 */
export function tipVoiceLang(text: string, viewerLang: string | null | undefined): string {
  const viewer = (viewerLang || 'en').toLowerCase().replace('_', '-');
  const base = viewer.split('-')[0];
  for (const [re, lang] of SCRIPT_LANGS) {
    if (re.test(text)) return SCRIPT_OF_LANG[base] === lang ? viewer : lang;
  }
  return SCRIPT_OF_LANG[base] ? 'en' : viewer;
}

/** `clip` is the sender's own recording: it plays in place of the reading of `text`. */
type Line = { text: string; clip?: string; host?: symbol };
const queue: Line[] = [];
let current: Line | undefined;
let draining = false;
/** Viewers who have turned tip readings off. Also honoured by a muted player. */
let enabled = true;
/** Told when a line starts being read, and when the last one ends. */
const listeners = new Set<(on: boolean) => void>();
export function onTipReading(listener: (on: boolean) => void): () => void {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}
const tellReading = (on: boolean) => listeners.forEach((listener) => listener(on));
/** Settles the line being read when it is cut short. */
let cutCurrent: (() => void) | null = null;

/** Turn tip readings on or off for this tab. Stops anything mid-sentence. */
export function setTipTtsEnabled(on: boolean): void {
  enabled = on;
  if (!on) cancelLines(undefined);
}

export function isTipTtsEnabled(): boolean {
  return enabled;
}

/** Cut the current reading and drop anything waiting. */
export function stopTipTts(): void {
  current = undefined;
  queue.length = 0;
  cutCurrent?.();
}

function viewerLanguage(): string {
  return typeof document !== 'undefined' ? document.documentElement.lang || 'en' : 'en';
}

async function drain(): Promise<void> {
  if (draining) return;
  draining = true;
  try {
    while (queue.length > 0) {
      const line = queue.shift();
      if (!line) break;
      if (!line.host && !enabled) continue;
      current = line;
      tellReading(true);
      const { text } = line;
      try {
        if (line.clip && (await playClip(line.clip))) continue;
        if (!text || current !== line) continue;
        const s = synth();
        if (!s) continue;
        const lang = tipVoiceLang(text, viewerLanguage());
        const voice = pickVoice(await loadVoices(), lang);
        if (!voice || current !== line) continue;
        await speakLine(s, text, voice);
      } catch {
        // One unreadable message must not stall the ones behind it, and a
        // stream losing its tip voice is not worth a toast on every gift.
      }
    }
  } finally {
    current = undefined;
    draining = false;
    tellReading(false);
  }
}

/** Longest a line may hold the queue if the engine never reports the end. */
const LINE_TIMEOUT_MS = 20_000;

function speakLine(s: SpeechSynthesis, text: string, voice: SpeechSynthesisVoice): Promise<void> {
  return new Promise((resolve) => {
    const u = new SpeechSynthesisUtterance(text);
    u.voice = voice;
    u.lang = voice.lang;
    let timer: ReturnType<typeof setTimeout> | null = null;
    const done = () => {
      if (timer !== null) clearTimeout(timer);
      timer = null;
      if (cutCurrent === cut) cutCurrent = null;
      resolve();
    };
    const cut = () => {
      s.cancel();
      done();
    };
    cutCurrent = cut;
    u.onend = done;
    u.onerror = done;
    // Some engines never fire onend (Chrome drops it on long idle tabs), and
    // a line that never ends would silence every tip behind it.
    timer = setTimeout(done, LINE_TIMEOUT_MS);
    s.speak(u);
  });
}

/** A recorded clip is capped at 15 seconds; a little more for a slow start. */
const CLIP_TIMEOUT_MS = 20_000;

/** One player for every clip, so the tap that unlocks it once covers them all. */
let clipPlayer: HTMLAudioElement | null = null;
function clipElement(): HTMLAudioElement | null {
  if (typeof Audio === 'undefined') return null;
  if (!clipPlayer) {
    clipPlayer = new Audio();
    clipPlayer.preload = 'auto';
  }
  return clipPlayer;
}

/**
 * Play the sender's own recording. Answers false when it could not start, so
 * the line can still be read instead; true once it played or was cut short.
 */
function playClip(url: string): Promise<boolean> {
  const el = clipElement();
  if (!el) return Promise.resolve(false);
  return new Promise((resolve) => {
    let started = false;
    let timer: ReturnType<typeof setTimeout> | null = null;
    const finish = (played: boolean) => {
      if (timer !== null) clearTimeout(timer);
      timer = null;
      el.onended = null;
      el.onerror = null;
      if (cutCurrent === cut) cutCurrent = null;
      resolve(played);
    };
    const cut = () => {
      el.pause();
      finish(true);
    };
    cutCurrent = cut;
    el.onended = () => finish(true);
    el.onerror = () => finish(started);
    timer = setTimeout(() => {
      el.pause();
      finish(started);
    }, CLIP_TIMEOUT_MS);
    el.muted = false;
    el.src = url;
    el.play().then(() => { started = true; }).catch(() => finish(false));
  });
}

/**
 * Read a tip message out over the stream, or play the sender's own recording
 * of it when the gift came with one.
 *
 * Safe to call for every gift: one with no message and no recording, or
 * nothing left after sanitising, is simply not queued.
 */
export function speakTipMessage(message: string | undefined | null, voice?: string | null): void {
  if (!enabled) return;
  const text = sanitiseTtsText(message);
  const clip = tipVoiceUrl(voice);
  if (!text && !clip) return;
  enqueueLine({ text, clip });
}

function enqueueLine(line: Line) {
  queue.push(line);
  while (queue.length > MAX_QUEUE) queue.shift();
  void drain();
}

// A feed player can mute itself behind the studio. It must not mute the host.
function cancelLines(host: symbol | undefined) {
  for (let i = queue.length - 1; i >= 0; i--) {
    if (queue[i].host === host) queue.splice(i, 1);
  }
  if (!current || current.host !== host) return;
  current = undefined;
  cutCurrent?.();
}

/** One reader per broadcast. Only the payment confirmation may feed it. */
export function createHostTipReader() {
  const host = Symbol();
  const recent = new Set<string>();
  return {
    stop: () => cancelLines(host),
    confirmed(payment: { paidAmount?: unknown; transactionHash?: unknown; message?: unknown; voice?: unknown }) {
      const amount = Number(payment?.paidAmount);
      if (!Number.isFinite(amount) || amount <= 0) return;
      const text = typeof payment?.message === "string" ? sanitiseTtsText(payment.message) : "";
      const clip = tipVoiceUrl(payment?.voice);
      if (!text && !clip) return;
      const hash = typeof payment.transactionHash === "string" ? payment.transactionHash.trim().toLowerCase() : "";
      if (hash) {
        if (recent.has(hash)) return;
        recent.add(hash);
        if (recent.size > 256) {
          const first = recent.values().next();
          if (!first.done) recent.delete(first.value);
        }
      }
      enqueueLine({ text, clip, host });
    },
  };
}

let primeArmed = false;
/** A few silent samples, enough for a browser to count the player as started by a tap. */
const SILENCE = 'data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQAAAAA=';

/**
 * List the device voices ahead of the first gift (Chrome fills them in late),
 * and unlock speech on the viewer's next tap: iOS Safari only speaks once
 * speech has started inside a gesture, and a gift arrives from a socket.
 */
export function warmTipTts(): void {
  void loadVoices().catch(() => undefined);
  if (primeArmed || typeof document === 'undefined') return;
  primeArmed = true;
  const prime = () => {
    primeSpeech();
    // The same tap lets the clip player start later from a socket event.
    const el = clipElement();
    if (el && el.paused && !el.src) {
      el.muted = true;
      el.src = SILENCE;
      el.play().then(() => el.pause()).catch(() => undefined).finally(() => { el.muted = false; });
    }
    document.removeEventListener('pointerdown', prime, true);
  };
  document.addEventListener('pointerdown', prime, true);
}
