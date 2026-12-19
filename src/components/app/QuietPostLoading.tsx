import { useTranslation } from 'react-i18next';
import '@/styles/quiet-post-loading.css';
import { LiveBufferRing } from './live/LiveBufferRing';
import { opensLiveRoom } from '@/lib/live-room-route';

export function LiveRoomLoading() {
  const { t } = useTranslation();
  return (
    <div data-post-loading data-startup-skeleton role="status" aria-label={t('common.loading', { defaultValue: 'Loading…' })}
      className="fixed inset-0 z-[100] grid place-items-center lg:relative lg:z-auto lg:min-h-[60dvh] lg:w-full"
      style={{ backgroundColor: '#000' }}>
      <LiveBufferRing show />
    </div>
  );
}

export function QuietPostLoading() {
  const { t } = useTranslation();
  return <div className="post-quiet-loader" role="status" aria-label={t('common.loading', { defaultValue: 'Loading…' })} />;
}

/** Used before the post component or its link has resolved. */
export function PostPageLoading() {
  if (typeof window !== 'undefined' && opensLiveRoom(window.location.pathname, window.history.state?.usr)) {
    return <LiveRoomLoading />;
  }
  return (
    <div data-post-loading data-startup-skeleton className="px-2 pt-14 lg:px-3">
      <QuietPostLoading />
    </div>
  );
}
