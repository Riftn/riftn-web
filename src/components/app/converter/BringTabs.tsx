import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import { PageTabs } from '@/components/app/page-kit/PageKit';

export type BringPart = 'link' | 'podcast' | 'all';

/**
 * The tabs of the one page for bringing content over: a link, a podcast feed
 * or a whole channel. The whole channel keeps its own address and share card.
 */
export function BringTabs({ value, onChange }: { value: BringPart; onChange?: (part: 'link' | 'podcast') => void }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  // The other half is one tap away: have it ready, so the tab never blanks.
  useEffect(() => {
    void (value === 'all' ? import('@/pages/YoutubeImportPage') : import('@/pages/app/YoutubeMigratePage')).catch(() => undefined);
  }, [value]);
  const go = (part: BringPart) => {
    if (part === 'all') navigate('/app/migrate-youtube', { replace: true });
    else if (onChange) onChange(part);
    else navigate(part === 'podcast' ? '/converter?tab=podcast' : '/converter', { replace: true });
  };
  return (
    <PageTabs value={value} onChange={go} tabs={[
      { id: 'link', label: t('bringContent.quick', 'Quick import') },
      { id: 'podcast', label: t('converter.podcast.tab') },
      { id: 'all', label: t('bringContent.all', 'Full migration') },
    ]} />
  );
}
