import { stripTranslatorNote } from '../_shared/translator-note.ts';

// Use the shared translation memory only for standard language pairs. Dialect
// codes can silently resolve to a different language or script upstream.
const MEMORY_LANGUAGES = new Set([
  'ar', 'de', 'en', 'es', 'fr', 'hi', 'id', 'it', 'ja', 'ko', 'nl', 'pl',
  'pt', 'ru', 'th', 'tr', 'uk', 'vi', 'zh',
]);

export function comparableLanguage(code: string): string {
  const normalized = code.toLowerCase().replace(/_/g, '-');
  if (/^zh-(?:hant|tw|hk|mo)(?:-|$)/.test(normalized)) return 'zh-tw';
  return normalized.split('-')[0];
}

export function canUseMyMemory(isPublic: boolean, text: string, source: string, target: string): boolean {
  return isPublic && source !== target && MEMORY_LANGUAGES.has(source)
    && MEMORY_LANGUAGES.has(target.toLowerCase()) && new TextEncoder().encode(text).length <= 500;
}

// A cashtag starts with a letter. "$10" is an amount, and a translation may
// rightly write it "10 $" or "10 dolar"; holding it fixed made every provider
// answer count as broken, so the whole message failed to translate.
const PROTECTED_TEXT = /(?:https?:\/\/|www\.)[^\s<>]+|[@#][\p{L}\p{M}\p{N}_]+(?:[.-][\p{L}\p{M}\p{N}_]+)*|\$[\p{L}_][\p{L}\p{M}\p{N}_]*(?:[.-][\p{L}\p{M}\p{N}_]+)*/giu;

export function translationProse(text: string): string {
  return text.replace(PROTECTED_TEXT, ' ');
}

// Compare the multiset to allow natural reordering while preserving the
// exact spelling and number of occurrences of each clickable token.
export function preservesProtectedText(input: string, output: string): boolean {
  const tokens = (text: string) => Array.from(text.matchAll(PROTECTED_TEXT), ([token]) =>
    token.replace(/[.,!?;:)\]}»。，！？；：）]+$/u, '')).sort();
  const expected = tokens(input);
  const actual = tokens(output);
  return expected.length === actual.length && expected.every((token, index) => token === actual[index]);
}

// A small model sometimes answers the text instead of translating it: a post
// that asks for better translations came back as a bulleted essay in bold
// about the phrase it quoted, and that essay was cached as the post. A real
// translation never adds markdown the author did not write, and never grows
// to several times the length of the original.
const WIDE_SCRIPT = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}\p{Script=Thai}]/u;
const BOLD = /\*\*[^*\n]+\*\*/;
const LIST_LINE = /^\s*(?:[-*•]|\d+[.)])\s+\S/m;

export function answersInsteadOfTranslating(input: string, output: string): boolean {
  if (BOLD.test(output) && !BOLD.test(input)) return true;
  if (LIST_LINE.test(output) && !LIST_LINE.test(input)) return true;
  // A note about the translation tacked on under it (see translator-note.ts).
  if (stripTranslatorNote(input, output).trim() !== output.trim()) return true;
  const inLength = input.trim().length;
  if (inLength < 20 || WIDE_SCRIPT.test(input)) return false;
  return output.trim().length > inLength * 3;
}

// Turkish says "never" twice: "asla" or "hiçbir zaman", and a negative verb.
// Without the second half the sentence turns around: "Never give up" was saved
// as "Asla pes et!", which tells the reader to give up. Questions are left out,
// because there the positive verb can be right.
const NEVER_TR = /(?<!\p{L})(?:asla|hiçbir zaman)(?!\p{L})/gu;
const NEGATIVE_TR = /\p{L}{2,}m[aeıiuü]|(?<!\p{L})(?:değil|yok)/u;

export function losesTurkishNever(output: string, target: string): boolean {
  if (target !== 'tr') return false;
  const sentences: string[] = output.toLocaleLowerCase('tr').match(/[^.!?…\n]+[.!?…]*/gu) ?? [];
  return sentences.some((sentence) => {
    if (sentence.includes('?') || sentence.search(NEVER_TR) < 0) return false;
    // "Asla!" and "Asla, ama asla!" have no verb to be negative.
    const rest = sentence.replace(NEVER_TR, ' ').match(/\p{L}{2,}/gu)?.filter((word) => word !== 'ama' && word !== 've') ?? [];
    return rest.length > 0 && !NEGATIVE_TR.test(rest.join(' '));
  });
}
