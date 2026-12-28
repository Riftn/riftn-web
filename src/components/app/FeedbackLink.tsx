import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { cn } from '@/lib/utils';

export function FeedbackLink({ source, className }: { source: 'converter' | 'migration'; className?: string }) {
  const { t } = useTranslation();
  return (
    <div data-on-scene data-scene-pane="note" className={cn('ms-4 mt-3 w-fit self-start', className)}>
      <Link to={`/feedback?source=${source}`} className="inline-flex min-h-8 items-center text-[13px] font-medium text-muted-foreground hover:text-foreground">
        {t('stats.feedback.title', 'Feedback')}
      </Link>
    </div>
  );
}
