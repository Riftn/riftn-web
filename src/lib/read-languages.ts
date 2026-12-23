/**
 * Languages I read
 * ================
 * Up to five languages the reader already reads. Posts, comments and chat lines
 * in them are left as written by auto-translate; the Translate control stays,
 * for the odd time a translation is wanted anyway.
 *
 * Kept on this device beside the auto-translate switch, and read at call time
 * so a change applies without a refresh. Kept in step with
 * riftn-mobile/libs/read-languages.ts.
 */

const KEY = 'riftn.translate.readLanguages';
export const MAX_READ_LANGUAGES = 5;
const listeners = new Set<() => void>();
let cached: string[] | null = null;

/** "el-GR" -> "el"; Traditional Chinese keeps its own code. */
export function baseLanguage(lang: string | null | undefined): string {
  const code = String(lang ?? '').toLowerCase().replace(/_/g, '-');
  if (/^zh-(hant|tw|hk|mo)(-|$)/.test(code)) return 'zh-tw';
  return code.split('-')[0];
}

function load(): string[] {
  if (cached) return cached;
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) || '[]');
    cached = Array.isArray(raw) ? raw.filter((x): x is string => typeof x === 'string' && !!x).slice(0, MAX_READ_LANGUAGES) : [];
  } catch {
    cached = [];
  }
  return cached;
}

function save(next: string[]): void {
  cached = next;
  try {
    localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    // Storage disabled; the list lasts for this visit.
  }
  listeners.forEach((listener) => listener());
}

export function subscribeReadLanguages(listener: () => void): () => void {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

/** The list, oldest first. The same array until it changes (safe for useSyncExternalStore). */
export function getReadLanguages(): string[] {
  return load();
}

/** True when auto-translate should leave text in this language alone. */
export function isReadLanguage(lang: string | null | undefined): boolean {
  if (!lang || ['auto', 'und', 'unknown'].includes(lang)) return false;
  const code = baseLanguage(lang);
  return load().some((l) => baseLanguage(l) === code);
}

/** Add a language. False when it is already there or the list is full. */
export function addReadLanguage(lang: string): boolean {
  const code = baseLanguage(lang);
  if (!code || isReadLanguage(code)) return false;
  const list = load();
  if (list.length >= MAX_READ_LANGUAGES) return false;
  save([...list, code]);
  return true;
}

export function removeReadLanguage(lang: string): void {
  const code = baseLanguage(lang);
  save(load().filter((l) => baseLanguage(l) !== code));
}

/** Tests only. */
export function resetReadLanguagesForTest(): void {
  cached = null;
}
