import { useTranslation } from 'react-i18next';
import { AppState, type AppStateSize } from '@/components/app/AppState';
import type { ThemeIconKey } from '@/components/app/war/WarHudIcon';

/**
 * "Couldn't load" with Retry: the one way the site says a fetch failed.
 * Without it a list falls through to its empty state and tells people they
 * have nothing, when the truth is we could not ask.
 */
export function LoadFailed({ onRetry, size = 'compact', icon, busy, className }: {
  onRetry: () => unknown;
  size?: AppStateSize;
  /** The page's own picture, on a page that shows nothing else. */
  icon?: ThemeIconKey;
  /** The retry is on its way. */
  busy?: boolean;
  className?: string;
}) {
  const { t } = useTranslation();
  return (
    <AppState
      kind="error"
      size={size}
      icon={icon}
      className={className}
      title={t('common.failedToLoad')}
      primaryAction={{ label: t('common.retry'), onClick: () => void onRetry(), loading: busy }}
    />
  );
}
