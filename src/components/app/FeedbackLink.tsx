import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { cn } from '@/lib/utils';

export function FeedbackLink({ source, className }: { source: 'converter' | 'migration'; className?: string }) {
  const { t } = useTranslation();
  return (
    <Link to={`/feedback?source=${source}`} data-kit-chip data-size="sm" className={cn('ms-4 mt-3 w-fit self-start', className)}>
      {t('stats.feedback.title', 'Feedback')}
    </Link>
  );
}
