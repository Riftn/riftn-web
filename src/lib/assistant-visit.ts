import { readDraft, writeDraft } from '@/lib/draft-cache';

/**
 * The Assistant keeps the conversation while somebody is around, and opens on
 * its start page again after the tab or app was closed or after a day away.
 * The conversation itself stays in the history.
 */
const DAY_MS = 24 * 60 * 60 * 1000;
const seenKey = (key: string) => `riftn.assistantSeen|${key}`;
/** Per tab: a reload keeps it, closing the tab or the app does not. */
function lastSeen(key: string): number {
  try { return Number(sessionStorage.getItem(seenKey(key))) || 0; } catch { return Date.now(); }
}
function markSeen(key: string, now: number): void {
  try { sessionStorage.setItem(seenKey(key), String(now)); } catch { /* storage blocked: keep the conversation */ }
}

/** True once per visit: the first look at this account's Assistant, or the first one after a day. */
export function isNewVisit(key: string, now = Date.now()): boolean {
  const last = lastSeen(key);
  markSeen(key, now);
  return !last || now - last > DAY_MS;
}

export const newDraftId = () => `new:${Date.now()}:${Math.random().toString(36).slice(2)}`;

/** Before anything reads it: a new visit starts without the last conversation. Unsent words on the start page stay. */
export function openOnStartPage(key: string): void {
  if (!isNewVisit(key)) return;
  try {
    const saved = JSON.parse(readDraft(key))?.value;
    if (saved?.id) writeDraft(key, JSON.stringify({ value: { ...saved, id: null, draft: newDraftId() } }));
  } catch { /* nothing saved yet */ }
}
