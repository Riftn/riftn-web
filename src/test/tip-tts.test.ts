import { describe, it, expect, vi, afterEach } from 'vitest';
import { sanitiseTtsText, tipVoiceLang, MAX_TTS_CHARS, createHostTipReader, setTipTtsEnabled, speakTipMessage, stopTipTts } from '@/lib/live/tip-tts';

const speak = vi.hoisted(() => vi.fn((line: SpeechSynthesisUtterance) => line.onend?.call(line, {} as SpeechSynthesisEvent)));
vi.mock('@/hooks/dub-preference', () => ({
  synth: () => ({ speak, cancel: vi.fn() }),
  loadVoices: async () => [],
  pickVoice: () => ({ lang: 'en' }),
  primeSpeech: vi.fn(),
}));

describe('host tip speech', () => {
  afterEach(() => {
    setTipTtsEnabled(true);
    vi.unstubAllGlobals();
    speak.mockClear();
  });
  it('only reads paid, nonempty lines once despite a muted background player', async () => {
    vi.stubGlobal('SpeechSynthesisUtterance', class { constructor(public text: string) {} });
    setTipTtsEnabled(false);
    const host = createHostTipReader();
    host.confirmed({ message: 'unpaid' });
    host.confirmed({ paidAmount: 0, message: 'zero' });
    host.confirmed({ paidAmount: Infinity, message: 'invalid' });
    host.confirmed({ paidAmount: 2, message: 'https://example.com' });
    host.confirmed({ paidAmount: '42', transactionHash: '0xABC', message: 'Hi https://example.com Mike' });
    host.confirmed({ paidAmount: 42, transactionHash: '0xabc', message: 'duplicate' });
    await new Promise(resolve => setTimeout(resolve, 0));
    expect(speak.mock.calls.map(([line]) => line.text)).toEqual(['Hi Mike']);
    host.stop();
  });
  it('drops pending lines during voice selection when the host leaves', async () => {
    vi.stubGlobal('SpeechSynthesisUtterance', class { constructor(public text: string) {} });
    const host = createHostTipReader();
    host.confirmed({ paidAmount: 1, message: 'first' });
    host.confirmed({ paidAmount: 2, message: 'second' });
    host.stop();
    await new Promise(resolve => setTimeout(resolve, 0));
    expect(speak).not.toHaveBeenCalled();
  });
  it('drops the reading behind the current one when a viewer leaves the live', async () => {
    vi.stubGlobal('SpeechSynthesisUtterance', class { constructor(public text: string) {} });
    speak.mockImplementationOnce(() => undefined);
    speakTipMessage('still reading');
    speakTipMessage('waiting its turn');
    await new Promise(resolve => setTimeout(resolve, 0));
    expect(speak).toHaveBeenCalledTimes(1);
    stopTipTts();
    await new Promise(resolve => setTimeout(resolve, 0));
    expect(speak).toHaveBeenCalledTimes(1);
  });
});

describe('sanitiseTtsText', () => {
  it('keeps an ordinary message intact', () => {
    expect(sanitiseTtsText('Big papa says hello, stream!')).toBe('Big papa says hello, stream!');
  });

  it('drops links rather than spelling them out', () => {
    // A speech engine reads a URL character by character, so one link is half a minute
    // of "aitch tee tee pee colon slash slash".
    expect(sanitiseTtsText('check https://riftn.com/app now')).toBe('check now');
  });

  it('collapses punctuation spam that would stall the synthesiser', () => {
    expect(sanitiseTtsText('hello!!!!!!!!!! there')).toBe('hello! there');
  });

  it('strips control characters', () => {
    const withControls = 'hi' + String.fromCharCode(7) + String.fromCharCode(0) + 'there';
    expect(sanitiseTtsText(withControls)).toBe('hi there');
  });

  it('caps length so one tip cannot hold the stream audio', () => {
    const long = 'word '.repeat(200);
    expect(sanitiseTtsText(long).length).toBeLessThanOrEqual(MAX_TTS_CHARS);
  });

  it('returns empty for nothing worth speaking', () => {
    expect(sanitiseTtsText('')).toBe('');
    expect(sanitiseTtsText(null)).toBe('');
    expect(sanitiseTtsText(undefined)).toBe('');
    // A message that was only a link has nothing left after sanitising, and
    // must not queue a silent reading.
    expect(sanitiseTtsText('https://example.com')).toBe('');
    expect(sanitiseTtsText('   ')).toBe('');
  });

  it('keeps letters from non-Latin scripts', () => {
    // The cap and the strip are about control characters and links, not about
    // which alphabet somebody types in.
    expect(sanitiseTtsText('привет мир')).toBe('привет мир');
    expect(sanitiseTtsText('こんにちは')).toBe('こんにちは');
  });
});

describe('tipVoiceLang', () => {
  it('reads Latin text in a Latin-script viewer language', () => {
    expect(tipVoiceLang('hola amigos', 'es')).toBe('es');
    expect(tipVoiceLang('hello', 'en-GB')).toBe('en-gb');
  });

  it('reads Latin text in English for a non-Latin viewer', () => {
    expect(tipVoiceLang('hello stream', 'ru')).toBe('en');
  });

  it('follows the script of the message', () => {
    expect(tipVoiceLang('привет', 'en')).toBe('ru');
    expect(tipVoiceLang('привіт', 'uk')).toBe('uk');
    expect(tipVoiceLang('こんにちは', 'en')).toBe('ja');
    expect(tipVoiceLang('مرحبا', 'fr')).toBe('ar');
  });
});
