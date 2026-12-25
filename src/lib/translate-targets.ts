/**
 * Languages a chat line can be translated into ("Translate to…" in the
 * message menu), with the ones you are most likely to want first.
 *
 * Every language Riftn itself comes in, which is also every language the
 * translator has a name for. Your last picks are remembered on this device
 * (same key as the app) so the next "Translate to…" starts with them.
 */
import { SUPPORTED_LANGUAGES } from '@/i18n';
import { baseLanguage } from '@/lib/read-languages';

export const RECENT_TARGETS_KEY = 'riftn.translate.recentTargets';
const MAX_RECENT = 4;
const MAX_SUGGESTED = 6;
/** Picked often enough on Riftn to fill the suggestions when you have no picks yet. */
const POPULAR = ['en', 'es', 'tr', 'ar', 'fr', 'pt', 'zh', 'hi', 'ru', 'de'];

export interface TargetLanguage {
  code: string;
  /** The name in the reader's own language ("Turkish" / "Türkçe" / "Turco"). */
  name: string;
  /** The name in that language itself ("Türkçe"). */
  nativeName: string;
  /** Short mark for the badge: "TR", "ZH". */
  mark: string;
}

const known = new Set(SUPPORTED_LANGUAGES.map((l) => l.code));

function displayNames(readerLang: string): Intl.DisplayNames | null {
  try {
    return new Intl.DisplayNames([readerLang.replace('_', '-'), 'en'], { type: 'language', fallback: 'none' });
  } catch {
    return null;
  }
}

function capitalise(name: string, lang: string): string {
  try { return name.charAt(0).toLocaleUpperCase(lang.replace('_', '-')) + name.slice(1); } catch { return name; }
}

/** Every target, named in the reader's language, sorted by that name. */
export function targetLanguages(readerLang: string): TargetLanguage[] {
  const names = displayNames(readerLang);
  const list = SUPPORTED_LANGUAGES.map((l) => {
    let name: string | undefined;
    try { name = names?.of(l.code === 'zh_tw' ? 'zh-Hant' : l.code === 'zh' ? 'zh-Hans' : l.code) ?? undefined; } catch { name = undefined; }
    return {
      code: l.code,
      name: name && name !== l.code ? capitalise(name, readerLang) : l.name,
      nativeName: l.nativeName,
      mark: baseLanguage(l.code).slice(0, 3).toUpperCase(),
    };
  });
  let collator: Intl.Collator | null = null;
  try { collator = new Intl.Collator(readerLang.replace('_', '-')); } catch { collator = null; }
  return list.sort((a, b) => (collator ? collator.compare(a.name, b.name) : a.name.localeCompare(b.name)));
}

export function readRecentTargets(): string[] {
  try {
    const raw = JSON.parse(localStorage.getItem(RECENT_TARGETS_KEY) || '[]');
    return Array.isArray(raw) ? raw.filter((c): c is string => typeof c === 'string' && known.has(c)).slice(0, MAX_RECENT) : [];
  } catch {
    return [];
  }
}

export function pushRecentTarget(code: string): void {
  if (!known.has(code)) return;
  try {
    const next = [code, ...readRecentTargets().filter((c) => c !== code)].slice(0, MAX_RECENT);
    localStorage.setItem(RECENT_TARGETS_KEY, JSON.stringify(next));
  } catch { /* private mode: the pick still works this time */ }
}

/**
 * The short list on top: your language, your recent picks, the language you
 * translate your own messages into, then the most used ones.
 */
export function suggestedTargets(readerLang: string, extra: Array<string | null | undefined> = []): string[] {
  const order = [readerLang, ...readRecentTargets(), ...extra, ...POPULAR];
  const out: string[] = [];
  for (const raw of order) {
    if (!raw) continue;
    const code = known.has(raw) ? raw : known.has(baseLanguage(raw)) ? baseLanguage(raw) : null;
    if (code && !out.includes(code)) out.push(code);
    if (out.length >= MAX_SUGGESTED) break;
  }
  return out;
}

const fold = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

/** Matches on the reader's name, the native name, the English name or the code. */
export function searchTargets(list: TargetLanguage[], query: string): TargetLanguage[] {
  const q = fold(query.trim());
  if (!q) return list;
  const english = new Map(SUPPORTED_LANGUAGES.map((l) => [l.code, l.name]));
  const starts: TargetLanguage[] = [];
  const contains: TargetLanguage[] = [];
  for (const lang of list) {
    const fields = [lang.name, lang.nativeName, english.get(lang.code) ?? '', lang.code].map(fold);
    if (fields.some((f) => f.startsWith(q))) starts.push(lang);
    else if (fields.some((f) => f.includes(q))) contains.push(lang);
  }
  return [...starts, ...contains];
}
