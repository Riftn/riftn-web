/**
 * Auto-translate budget
 * =====================
 * How many translations one device may start on its own in an hour.
 *
 * Auto-translate runs on every foreign line a reader sees: posts, room chats,
 * and messages they receive. A normal session uses a few dozen an hour. A
 * busy foreign-language group or a script left scrolling could ask for
 * thousands, and each cache miss can reach a paid tier. Past the budget the
 * app stops translating unasked until the hour rolls over; the Translate
 * button still works, since a person pressing it is not a runaway loop.
 *
 * The server keeps its own per-IP limit and daily cap; this keeps honest
 * clients from getting anywhere near them.
 *
 * @module lib/auto-translate-budget
 */

export const AUTO_TRANSLATE_HOURLY_BUDGET = 150;
/** Chat lines count on their own, so a long feed never leaves a chat untranslated. */
export const CHAT_TRANSLATE_HOURLY_BUDGET = 300;
const WINDOW_MS = 60 * 60 * 1000;
const KEY = 'riftn-auto-translate-budget';
const CHAT_KEY = 'riftn-auto-translate-budget-chat';

const memory: Record<string, number[]> = {};

function read(key: string, now: number): number[] {
  let stamps = memory[key] ?? [];
  try {
    const raw = localStorage.getItem(key);
    if (raw) stamps = JSON.parse(raw);
  } catch {
    // Storage unavailable: the in-memory copy still limits this tab.
  }
  return Array.isArray(stamps) ? stamps.filter((t) => typeof t === 'number' && now - t < WINDOW_MS && t <= now) : [];
}

/** Claims one automatic translation. False once this hour's budget is spent. */
export function takeAutoTranslateSlot(now = Date.now(), chat = false): boolean {
  const key = chat ? CHAT_KEY : KEY;
  const stamps = read(key, now);
  if (stamps.length >= (chat ? CHAT_TRANSLATE_HOURLY_BUDGET : AUTO_TRANSLATE_HOURLY_BUDGET)) {
    memory[key] = stamps;
    return false;
  }
  stamps.push(now);
  memory[key] = stamps;
  try {
    localStorage.setItem(key, JSON.stringify(stamps));
  } catch {
    // Not persisted; the in-memory copy still counts.
  }
  return true;
}

/** Tests only. */
export function __resetAutoTranslateBudget() {
  delete memory[KEY];
  delete memory[CHAT_KEY];
  try { localStorage.removeItem(KEY); localStorage.removeItem(CHAT_KEY); } catch { /* ignore */ }
}
