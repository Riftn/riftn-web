import { stableNavigate } from '@/lib/client-navigate';

let waiting: string | null = null;

/**
 * Opens the assistant in a new chat and asks it this straight away. For our own
 * buttons: the words are handed over in memory, never in the address, so a link
 * can fill in the box but can't ask something in the reader's name.
 */
export function askAssistant(prompt: string): void {
  waiting = prompt;
  stableNavigate('/app/assistant');
}

/** What a button just handed over, once. */
export function takeAssistantAsk(): string | null {
  const ask = waiting;
  waiting = null;
  return ask;
}
