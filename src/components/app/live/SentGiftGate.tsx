import { lazy, Suspense, useSyncExternalStore } from 'react';
import { sentGiftStageWanted, watchSentGiftStage } from '@/lib/live/sent-gifts';

const SentGiftStage = lazy(() => import('./SentGiftStage'));

/**
 * Loads the whole-window gift stage the first time a live's tip sheet opens,
 * and keeps it after: a gift outlives the sheet, card or story it was sent from.
 */
export function SentGiftGate() {
  const wanted = useSyncExternalStore(watchSentGiftStage, sentGiftStageWanted, () => false);
  if (!wanted) return null;
  return (
    <Suspense fallback={null}>
      <SentGiftStage />
    </Suspense>
  );
}
