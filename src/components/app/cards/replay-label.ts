import { useTranslation } from 'react-i18next';
import type { ReplayPhase } from '@/lib/live-replay';

/** The label for a replay phase, or undefined to keep the caller's. */
export function useReplayLabel(replay: ReplayPhase | undefined): string | undefined {
  const { t } = useTranslation();
  if (replay === 'pending') return t('liveReplay.preparing', { defaultValue: 'Preparing replay…' });
  if (replay === 'none') return t('liveReplay.none', { defaultValue: 'No recording available' });
  if (replay === 'failed') return t('liveReplay.failed', { defaultValue: 'Recording unavailable' });
  return undefined;
}
