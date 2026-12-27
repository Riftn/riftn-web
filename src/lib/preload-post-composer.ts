import { answerFirst } from './answer-first';
import { quietly } from './lazy-with-retry';

let warm = false;

/**
 * Warm media composition only when the reader approaches Create. Asking for its
 * files is work of its own, so the finger is answered before it starts.
 */
export function warmPostComposer(): void {
  if (warm || (navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData) return;
  warm = true;
  answerFirst(() => {
    void quietly(() => import('@/features/post/PostModal')).catch(() => { warm = false; });
  }, true);
}
