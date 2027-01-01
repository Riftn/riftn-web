import { useTranslation } from 'react-i18next';
import Back from '@/components/ui/cut-icons/back';

/** What Kids Mode gets instead of the square. */
export function Gate({ onLeave }: { onLeave: () => void }) {
  const { t } = useTranslation();
  return <main className="square-gate">
    <button className="square-icon" aria-label={t('common.back', 'Back')} onClick={onLeave}><Back /></button>
    <div className="square-words"><h1>{t('square.title', 'Town Hall Square')}</h1><p>{t('square.kids', 'The square is closed in Kids Mode.')}</p></div>
  </main>;
}
