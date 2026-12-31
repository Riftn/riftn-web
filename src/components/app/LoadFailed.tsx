import { useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { AppState, type AppStateSize } from '@/components/app/AppState';
import type { ThemeIconKey } from '@/components/app/war/WarHudIcon';

/**
 * "Couldn't load" with Retry: the one way the site says a fetch failed.
 * Without it a list falls through to its empty state and tells people they
 * have nothing, when the truth is we could not ask. It asks again by itself
 * once the connection is back.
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
  const again = useRef(onRetry);
  again.current = onRetry;
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    // Failed queries are asked again on their own, which takes this off the
    // screen first: the wait keeps that from becoming two requests.
    const online = () => {
      timer = setTimeout(() => void again.current(), 400);
    };
    window.addEventListener('online', online);
    return () => {
      clearTimeout(timer);
      window.removeEventListener('online', online);
    };
  }, []);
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
