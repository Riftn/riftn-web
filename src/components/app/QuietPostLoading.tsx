import { useTranslation } from 'react-i18next';
import '@/styles/quiet-post-loading.css';

export function QuietPostLoading() {
  const { t } = useTranslation();
  return <div className="post-quiet-loader" role="status" aria-label={t('common.loading', { defaultValue: 'Loading…' })} />;
}

/** Used before the post component or its link has resolved. */
export function PostPageLoading() {
  return (
    <div data-post-loading data-startup-skeleton className="px-2 pt-14 lg:px-3">
      <QuietPostLoading />
    </div>
  );
}
