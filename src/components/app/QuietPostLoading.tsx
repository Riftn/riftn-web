import { useTranslation } from 'react-i18next';
import '@/styles/quiet-post-loading.css';

export function QuietPostLoading() {
  const { t } = useTranslation();
  return <div className="post-quiet-loader" role="status" aria-label={t('common.loading', { defaultValue: 'Loading…' })} />;
}
