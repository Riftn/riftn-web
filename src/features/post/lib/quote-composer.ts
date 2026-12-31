import type { DeHubNFT } from '@/lib/api/dehub/types';
import type { Draft } from '../components/DraftsSheet';

export type QuoteRequest = { source: DeHubNFT | number; draft?: Draft };
type Listener = (request: QuoteRequest) => void;

// A card may be recycled or its viewer closed while the composer is open.
// Only the app-level host owns the selected source and the modal.
const listeners = new Set<Listener>();

export function onQuoteRequest(listener: Listener) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

export function openQuoteComposer(source: QuoteRequest['source'], draft?: Draft) {
  for (const listener of listeners) listener({ source, draft });
}

export function canQuotePost(id: number | undefined, visibility?: string, policy?: string, own?: boolean) {
  return id != null && Number.isSafeInteger(id) && id > 0 &&
    (!visibility || visibility === 'public') && (policy !== 'nobody' || !!own);
}
