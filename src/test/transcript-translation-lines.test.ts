import { describe, expect, it, vi } from 'vitest';
import {
  looksCut, looksUntranslated, MAX_SPLITS, packTranscript, readReply, translateBatch, type Ask,
} from '../../supabase/functions/translate-transcript/lines';

const items = (n: number) => Array.from({ length: n }, (_, i) => ({ text: `source line ${i + 1}` }));
const linesOf = (numbered: string) => numbered.split('\n').map((l) => l.replace(/^\d+\. /, ''));
const reply = (numbered: string) => linesOf(numbered).map((text, i) => ({ line: i + 1, text: `es ${text}` }));
const silent: Ask = async () => null;

describe('readReply', () => {
  it('puts lines back by number', () => {
    expect(readReply([{ line: 2, text: 'dos' }, { line: 1, text: 'uno' }], items(2))).toEqual(['uno', 'dos']);
  });

  it('refuses missing, repeated, unnumbered and empty lines', () => {
    expect(readReply([{ line: 1, text: 'uno dos' }], items(2))).toBeNull();
    expect(readReply([{ line: 1, text: 'uno' }, { line: 1, text: 'dos' }], items(2))).toBeNull();
    expect(readReply(['uno', 'dos'], items(2))).toBeNull();
    expect(readReply([{ line: 1, text: 'uno dos' }, { line: 2, text: ' ' }], items(2))).toBeNull();
  });

  it('reads numbered strings, and drops a number copied into the text', () => {
    expect(readReply(['1. uno', '2. dos'], items(2))).toEqual(['uno', 'dos']);
    expect(readReply([{ line: 1, text: '1. uno' }, { line: 2, text: 'dos' }], items(2))).toEqual(['uno', 'dos']);
  });
});

describe('readReply, lines out of step', () => {
  const spoken = [
    { text: 'The group does not bring you closer.' },
    { text: 'Around you, thousands of people repeat it.' },
    { text: 'Your parents believe it too.' },
  ];

  it('refuses a full reply whose translations sit one line off', () => {
    expect(readReply([
      { line: 1, from: 'The group does not', text: 'uno' },
      { line: 2, from: 'Your parents believe it', text: 'tres' },
      { line: 3, from: 'Your parents believe it', text: 'tres' },
    ], spoken)).toBeNull();
  });

  it('accepts matching, missing and mangled quotes', () => {
    const texts = ['uno', 'dos', 'tres'];
    const withQuotes = (from: (string | undefined)[]) => texts.map((text, i) => ({ line: i + 1, from: from[i], text }));
    expect(readReply(withQuotes(['the group, does not', '"Around you thousands', 'Your parents believe']), spoken)).toEqual(texts);
    expect(readReply(withQuotes([undefined, '', 'Tus padres']), spoken)).toEqual(texts);
  });

  it('accepts lines that open with the same words', () => {
    const same = [{ text: 'I think so' }, { text: 'I think so too, really' }, { text: 'I think so' }];
    expect(readReply(same.map((s, i) => ({ line: i + 1, from: 'I think so', text: `t${i}` })), same)).toEqual(['t0', 't1', 't2']);
  });
});

describe('lines cut short', () => {
  const summary = { text: 'MRI uses a strong magnet to align hydrogen atoms, then radio pulses disturb them; the signals build a picture.' };
  const cutText = 'MRI utiliza un imán fuerte';
  const fullText = 'La resonancia usa un imán fuerte para alinear átomos de hidrógeno y pulsos de radio que los alteran; las señales forman la imagen.';
  const say = (text: string): Ask => async () => [{ line: 1, text }];

  it('tells a cut line from a compact language', () => {
    expect(looksCut(summary.text, cutText)).toBe(true);
    expect(looksCut(summary.text, fullText)).toBe(false);
    expect(looksCut('transformer une journée de pluie en une journée ensoleillée.', '把雨天变成晴天。')).toBe(false);
    expect(looksCut('Yes, of course I do', 'Sí')).toBe(false);
  });

  it('refuses a batch with a cut line in it', () => {
    expect(readReply([{ line: 1, text: cutText }, { line: 2, text: 'hola' }], [summary, { text: 'hello' }])).toBeNull();
  });

  it('asks the next provider when a line sent alone comes back cut', async () => {
    await expect(translateBatch([summary], { usual: [say(cutText), say(fullText)], lastResort: silent }, { splits: 0 }))
      .resolves.toEqual([fullText]);
  });

  it('believes two providers that are both brief, and never one alone', async () => {
    await expect(translateBatch([summary], { usual: [say('Imán'), say(cutText)], lastResort: silent }, { splits: 0 }))
      .resolves.toEqual([cutText]);
    await expect(translateBatch([summary], { usual: [say(cutText), silent], lastResort: silent }, { splits: 0 }))
      .rejects.toThrow('cut short');
  });
});

describe('packTranscript', () => {
  it('never puts the summary in a batch with spoken lines, and leaves blanks out', () => {
    expect(packTranscript([{ text: 'hello' }, { text: ' ' }], [{ text: 'A summary' }, { text: '' }, { text: 'Chapter' }]))
      .toEqual([[{ text: 'hello' }], [{ text: 'A summary' }, { text: 'Chapter' }]]);
  });
});

describe('translateBatch', () => {
  it('halves a batch whose lines were merged and keeps every line in step', async () => {
    const merging: Ask = async (numbered, count) => (count > 4 ? reply(numbered).slice(0, count - 3) : reply(numbered));
    const out = await translateBatch(items(16), { usual: [merging, silent], lastResort: silent }, { splits: MAX_SPLITS });
    expect(out).toEqual(items(16).map((i) => `es ${i.text}`));
  });

  it('fails rather than returning the original when a line never comes back', async () => {
    const gap: Ask = async (numbered) => (numbered.includes('source line 3')
      ? [{ line: 1, text: '' }]
      : reply(numbered));
    await expect(translateBatch(items(4), { usual: [gap], lastResort: silent }, { splits: MAX_SPLITS }))
      .rejects.toThrow('translation incomplete');
  });

  it('stops splitting at the cap', async () => {
    const short = vi.fn(async (_numbered: string, _count: number): Promise<unknown[] | null> => [{ line: 1, text: 'uno' }]);
    await expect(translateBatch(items(60), { usual: [short], lastResort: silent }, { splits: 5 }))
      .rejects.toThrow('translation incomplete');
    expect(short.mock.calls.length).toBeLessThanOrEqual(11);
  });

  it('asks the last resort once, and does not split, when nobody answers', async () => {
    const last = vi.fn(async (_numbered: string, _count: number): Promise<unknown[] | null> => null);
    await expect(translateBatch(items(10), { usual: [silent, silent], lastResort: last }, { splits: MAX_SPLITS }))
      .rejects.toThrow('provider returned no translations');
    expect(last).toHaveBeenCalledTimes(1);
  });
});

describe('looksUntranslated', () => {
  const source = Array.from({ length: 10 }, (_, i) => ({ text: `This is a longer spoken line number ${i}` }));
  const withOriginals = (n: number) => source.map((s, i) => (i < n ? s : { text: `Una línea traducida ${i}` }));

  it('flags a row with more than a fifth of its longer lines unchanged', () => {
    expect(looksUntranslated(source, withOriginals(3))).toBe(true);
    expect(looksUntranslated(source, withOriginals(2))).toBe(false);
  });

  it('ignores short lines, which can be the same in both languages', () => {
    const short = [{ text: 'OK' }, { text: 'Riftn' }];
    expect(looksUntranslated(short, short)).toBe(false);
  });
});
