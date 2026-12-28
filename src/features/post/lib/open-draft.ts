/**
 * Opening a saved draft from outside the composer (the Drafts tab on your own
 * profile). The draft waits here until the composer is open, then the
 * composer fills itself from it exactly as picking it in its own Drafts sheet
 * does, so closing it again updates that draft rather than adding a copy.
 */
import type { Draft } from '../components/DraftsSheet';

const EVENT = 'riftn:open-post-draft';
let pending: Draft | null = null;

export function requestOpenDraft(draft: Draft): void {
  pending = draft;
  if (typeof window !== 'undefined') window.dispatchEvent(new Event(EVENT));
}

export function takePendingDraft(): Draft | null {
  const draft = pending;
  pending = null;
  return draft;
}

export function onOpenDraftRequest(cb: () => void): () => void {
  if (typeof window === 'undefined') return () => undefined;
  window.addEventListener(EVENT, cb);
  return () => window.removeEventListener(EVENT, cb);
}
