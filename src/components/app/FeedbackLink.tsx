import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';

export function FeedbackLink({ source }: { source: 'converter' | 'migration' }) {
  const { t } = useTranslation();
  return (
    <div data-on-scene data-scene-pane="note" className="mt-3 w-fit self-start">
      <Link to={`/feedback?source=${source}`} className="inline-flex min-h-8 items-center text-[13px] font-medium text-muted-foreground hover:text-foreground">
        {t('stats.feedback.title', 'Feedback')}
      </Link>
    </div>
  );
}
