import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';

export function FeedbackLink({ source }: { source: 'converter' | 'migration' }) {
  const { t } = useTranslation();
  return (
    <Link to={`/feedback?source=${source}`} data-kit-chip data-size="sm" className="ms-4 mt-3 w-fit self-start">
      {t('stats.feedback.title', 'Feedback')}
    </Link>
  );
}
