import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

const speak = vi.fn((utterance: { onend?: () => void }) => { setTimeout(() => utterance.onend?.(), 0); });
vi.mock('@/hooks/dub-preference', () => ({
  loadVoices: () => Promise.resolve([{ lang: 'en-US' }]),
  pickVoice: (voices: unknown[]) => voices[0],
  primeSpeech: () => undefined,
  synth: () => ({ speak, cancel: () => undefined }),
}));
vi.mock('@/lib/api/dehub/core', () => ({ authedUpload: vi.fn() }));

import { speakTipMessage, createHostTipReader, setTipTtsEnabled, stopTipTts } from '@/lib/live/tip-tts';
import { tipVoiceKey, tipVoiceUrl, uploadTipVoice } from '@/lib/live/tip-voice';
import { authedUpload } from '@/lib/api/dehub/core';

const KEY = 'tip-voice/0123456789abcdef01234567-1800000000000-0123456789abcdef.webm';
const URL_OF_KEY = `https://dehubcdn.ams3.cdn.digitaloceanspaces.com/${KEY}`;

/** Stands in for the browser's audio element: records what it was asked to play. */
class FakeAudio {
  static made: FakeAudio[] = [];
  static refuse = false;
  src = '';
  muted = false;
  preload = '';
  paused = true;
  onended: (() => void) | null = null;
  onerror: (() => void) | null = null;
  played: string[] = [];
  constructor() { FakeAudio.made.push(this); }
  play() {
    if (FakeAudio.refuse) return Promise.reject(new Error('blocked'));
    this.paused = false;
    this.played.push(this.src);
    setTimeout(() => this.onended?.(), 0);
    return Promise.resolve();
  }
  pause() { this.paused = true; }
}

const settle = () => new Promise((resolve) => setTimeout(resolve, 20));

describe("a gift's line in the sender's own voice", () => {
  beforeEach(() => {
    // The queue keeps one player for every clip, so it outlives a test.
    FakeAudio.made.forEach((audio) => { audio.played = []; });
    FakeAudio.refuse = false;
    speak.mockClear();
    vi.stubGlobal('Audio', FakeAudio as unknown as typeof Audio);
    vi.stubGlobal('SpeechSynthesisUtterance', class { constructor(public text: string) {} });
    setTipTtsEnabled(true);
  });
  afterEach(() => {
    stopTipTts();
    vi.unstubAllGlobals();
  });

  it('only turns our own clip keys into something to play', () => {
    expect(tipVoiceUrl(KEY)).toBe(URL_OF_KEY);
    for (const bad of [undefined, null, 7, '', 'https://example.com/a.mp3', URL_OF_KEY, `comments/${KEY.slice(10)}`, `${KEY}?x=1`, `tip-voice/../${KEY.slice(10)}`]) {
      expect(tipVoiceUrl(bad)).toBeUndefined();
      expect(tipVoiceKey(bad)).toBeUndefined();
    }
  });

  it('plays the recording in place of the reading', async () => {
    speakTipMessage('hello room', KEY);
    await settle();
    expect(FakeAudio.made.flatMap((a) => a.played)).toEqual([URL_OF_KEY]);
    expect(speak).not.toHaveBeenCalled();
  });

  it('plays a recording that came with no typed line', async () => {
    speakTipMessage('', KEY);
    await settle();
    expect(FakeAudio.made.flatMap((a) => a.played)).toEqual([URL_OF_KEY]);
  });

  it('reads the typed line when the recording will not start', async () => {
    FakeAudio.refuse = true;
    speakTipMessage('hello room', KEY);
    await settle();
    expect(speak).toHaveBeenCalledTimes(1);
  });

  it('reads the line as before when the gift names something that is not our clip', async () => {
    speakTipMessage('hello room', 'https://example.com/loud.mp3');
    await settle();
    expect(FakeAudio.made.flatMap((a) => a.played)).toEqual([]);
    expect(speak).toHaveBeenCalledTimes(1);
  });

  it('stays silent for a viewer who turned readings off', async () => {
    setTipTtsEnabled(false);
    speakTipMessage('hello room', KEY);
    await settle();
    expect(FakeAudio.made.flatMap((a) => a.played)).toEqual([]);
    expect(speak).not.toHaveBeenCalled();
  });

  it('plays a paid gift\'s recording for the host, once', async () => {
    const reader = createHostTipReader();
    reader.confirmed({ paidAmount: 1000, transactionHash: 'app:send:1', voice: KEY });
    reader.confirmed({ paidAmount: 1000, transactionHash: 'app:send:1', voice: KEY });
    reader.confirmed({ paidAmount: 0, transactionHash: 'app:send:2', voice: KEY });
    await settle();
    expect(FakeAudio.made.flatMap((a) => a.played)).toEqual([URL_OF_KEY]);
    reader.stop();
  });

  it('uploads a clip and answers with its key', async () => {
    vi.mocked(authedUpload).mockResolvedValueOnce({ voice: KEY, seconds: 4.2 });
    await expect(uploadTipVoice(new Blob(['x'], { type: 'audio/webm' }))).resolves.toBe(KEY);
    expect(vi.mocked(authedUpload).mock.calls[0][0]).toBe('/api/live/tip-voice');
    vi.mocked(authedUpload).mockResolvedValueOnce({ voice: 'https://example.com/a.mp3' });
    await expect(uploadTipVoice(new Blob(['x'], { type: 'audio/webm' }))).rejects.toThrow();
  });
});
