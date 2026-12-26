import { useTranslation } from 'react-i18next';
import { KitButton, PageEmpty } from '@/components/app/page-kit/PageKit';

/** Never say "no ads yet" when they only failed to load. */
export function AdsFailed({ retry }: { retry: () => void }) {
  const { t } = useTranslation();
  return <PageEmpty icon="ads" title={t('ads.loadFailed', 'Something went wrong. Please try again.')} action={<KitButton onClick={retry}>{t('ads.retry')}</KitButton>} />;
}
