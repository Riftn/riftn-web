// The line-by-line half of transcript translation, free of Deno and network
// code so the web test suite can run it as it is.
//
// The rule it keeps: a translated line sits on the line it came from, or the
// run fails. Models merge short neighbouring lines and answer with fewer. The
// gap used to be filled with the original text, which was then stored as a
// finished translation.

export interface Item { text: string }

const CHUNK_SIZE = 60;
/** A speaker turn can run to a thousand characters, so sixty of them would
 *  sail past the provider's max_tokens. Pack by character budget instead,
 *  sized so a translation into CJK still fits. */
export const CHUNK_MAX_CHARS = 4000;
/** Batches one run may split in half. Each split costs two more batches, so
 *  this is what bounds the price of a transcript the models keep merging. */
export const MAX_SPLITS = 24;

/** One provider. Resolves to the raw reply, or null when it gave none. */
export type Ask = (numbered: string, count: number) => Promise<unknown[] | null>;

export interface Providers {
  /** Tried in order for every batch. */
  usual: Ask[];
  /** Only when none of the usual ones answered at all. */
  lastResort: Ask;
}

export interface SplitBudget { splits: number }

/** The spoken lines and the write-up about them (summary, chapter titles) as
 *  separate batches. Sent together, the summary was read out as the last
 *  spoken lines of a dub. Blank lines are left out: they come back missing. */
export function packTranscript(spoken: Item[], writeUp: Item[]): Item[][] {
  return [spoken, writeUp].flatMap((items) => packItems(items.filter((item) => item.text.trim())));
}

export function packItems(items: Item[]): Item[][] {
  const packs: Item[][] = [];
  let cur: Item[] = [];
  let chars = 0;
  for (const item of items) {
    if (cur.length && (cur.length >= CHUNK_SIZE || chars + item.text.length > CHUNK_MAX_CHARS)) {
      packs.push(cur);
      cur = [];
      chars = 0;
    }
    cur.push(item);
    chars += item.text.length;
  }
  if (cur.length) packs.push(cur);
  return packs;
}

/** Drop a list number the model copied from the input. A line that opens with
 *  that number in the original keeps it. */
export function stripLineNumber(translated: string, index: number, source: string): string {
  const copied = translated.match(/^\s*\(?(\d{1,3})[.):]\s+/);
  if (!copied || Number(copied[1]) !== index + 1) return translated;
  if (/^\s*\(?\d/.test(source)) return translated;
  return translated.slice(copied[0].length);
}

function readEntry(entry: unknown): { line: number; text: string; from?: unknown } {
  if (typeof entry === 'string') {
    const numbered = entry.match(/^\s*\(?(\d{1,3})[.):]\s+([\s\S]*)$/);
    return numbered ? { line: Number(numbered[1]), text: numbered[2] } : { line: NaN, text: entry };
  }
  const { line, text, from } = (entry ?? {}) as { line?: unknown; text?: unknown; from?: unknown };
  return { line: Number(line), text: typeof text === 'string' ? text : '', from };
}

const plain = (text: string) => text.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');

function sharedStart(a: string, b: string): number {
  let n = 0;
  while (n < a.length && n < b.length && a[n] === b[n]) n++;
  return n;
}

/** Shorter matches than this happen by chance. */
const SAME_START_CHARS = 4;

/** True when the original words quoted beside a translation open some other
 *  line better than the one it was numbered for. A batch can come back with the
 *  right count and every number present, and still sit one line off. */
function quotesAnotherLine(from: unknown, index: number, starts: string[]): boolean {
  if (typeof from !== 'string') return false;
  const quoted = plain(from);
  const own = sharedStart(quoted, starts[index]);
  return starts.some((start) => {
    const n = sharedStart(quoted, start);
    return n >= SAME_START_CHARS && n > own;
  });
}

/** Letters and digits, with a Chinese, Japanese or Korean one counted as the
 *  two or three Latin letters it stands for. */
function spokenLength(text: string): number {
  let n = 0;
  for (const c of text.normalize('NFKC')) {
    if (/[\p{L}\p{N}\p{M}]/u.test(c)) n += c.codePointAt(0)! >= 0x2E80 ? 2.5 : 1;
  }
  return n;
}

const SHORT_CHECK_FROM = 40;
const LEAST_SHARE = 0.3;

/** True when most of a line is missing from its translation. Of 8,000 stored
 *  lines, nearly all of the 2% this short were cut off or belonged to another line. */
export function looksCut(source: string, translated: string): boolean {
  const length = spokenLength(source);
  return length >= SHORT_CHECK_FROM && spokenLength(translated) < length * LEAST_SHARE;
}

/** The reply in input order, or null unless every line came back exactly once
 *  whole and on its own number. A batch of one is not checked for length here:
 *  it cannot be split further, so `translateBatch` decides. */
export function readReply(reply: unknown[] | null, items: Item[]): string[] | null {
  if (!Array.isArray(reply) || !reply.length) return null;
  if (items.length === 1) {
    // Nothing to be out of step with. A line answered in pieces is one line.
    const whole = reply
      .map((entry) => (typeof entry === 'string' ? entry : readEntry(entry).text).trim())
      .filter(Boolean)
      .join(' ');
    return whole ? [stripLineNumber(whole, 0, items[0].text)] : null;
  }
  if (reply.length !== items.length) return null;
  const starts = items.map((item) => plain(item.text));
  const out: (string | undefined)[] = new Array(items.length).fill(undefined);
  for (const entry of reply) {
    const { line, text, from } = readEntry(entry);
    if (!Number.isInteger(line) || line < 1 || line > items.length) return null;
    if (out[line - 1] !== undefined || !text.trim()) return null;
    if (quotesAnotherLine(from, line - 1, starts)) return null;
    if (looksCut(items[line - 1].text, text)) return null;
    out[line - 1] = stripLineNumber(text, line - 1, items[line - 1].text);
  }
  return out as string[];
}

/** Translate one batch, halving it for as long as lines go missing. */
export async function translateBatch(items: Item[], providers: Providers, budget: SplitBudget): Promise<string[]> {
  // A line break inside a line would read as another line.
  const numbered = items.map((item, i) => `${i + 1}. ${item.text.replace(/\s*\n\s*/g, ' ')}`).join('\n');
  let answered = false;
  const cut: string[] = [];
  const whole = (lines: string[] | null): lines is string[] => {
    if (!lines) return false;
    if (items.length > 1 || !looksCut(items[0].text, lines[0])) return true;
    cut.push(lines[0]);
    return false;
  };
  for (const ask of providers.usual) {
    const reply = await ask(numbered, items.length);
    if (reply?.length) answered = true;
    const lines = readReply(reply, items);
    if (whole(lines)) return lines;
  }
  if (!answered) {
    const reply = await providers.lastResort(numbered, items.length);
    // Nobody is answering. Smaller batches would only ask more often.
    if (!reply?.length) throw new Error('provider returned no translations');
    const lines = readReply(reply, items);
    if (whole(lines)) return lines;
  }
  if (items.length === 1) {
    // Two providers that both answer this briefly are right: some lines are
    // mostly filler.
    if (cut.length > 1) return [cut.reduce((a, b) => (spokenLength(b) > spokenLength(a) ? b : a))];
    throw new Error('translation incomplete: a line came back empty or cut short');
  }
  if (budget.splits <= 0) throw new Error(`translation incomplete: lines still missing after ${MAX_SPLITS} smaller batches`);
  budget.splits--;
  const half = Math.ceil(items.length / 2);
  const first = await translateBatch(items.slice(0, half), providers, budget);
  return [...first, ...await translateBatch(items.slice(half), providers, budget)];
}

/** Left on a finished row that still reads like the original after a run with
 *  the checks above, so it is translated again once and not on every view. */
export const UNCHANGED_NOTE = 'many lines match the original';

const LONG_LINE_CHARS = 20;
const UNCHANGED_SHARE = 0.2;

/** True when a large share of the longer lines is still the original text.
 *  Short lines are left out: names and "OK" are the same in any language. */
export function looksUntranslated(source: Item[], translated: unknown): boolean {
  if (!Array.isArray(translated)) return false;
  let long = 0;
  let same = 0;
  source.forEach((line, i) => {
    const text = (line.text ?? '').trim();
    if (text.length <= LONG_LINE_CHARS) return;
    long++;
    if (String(translated[i]?.text ?? '').trim() === text) same++;
  });
  return long > 0 && same / long > UNCHANGED_SHARE;
}
