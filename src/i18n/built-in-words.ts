/**
 * English words that came along with the code that shows them
 * (src/build/built-in-words-plugin.ts). They wait here until the translator is up.
 */
type Words = Record<string, string | string[]>;

const waiting: Words[] = [];
let take: ((words: Words) => void) | undefined;

export function builtInWords(words: Words): void {
  if (take) take(words);
  else waiting.push(words);
}

export function onBuiltInWords(receive: (words: Words) => void): void {
  take = receive;
  waiting.splice(0).forEach(receive);
}
