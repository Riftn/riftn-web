import { useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { SEOHead } from '@/components/SEOHead';
import { feedbackPage } from '../../../server/feedback-page.js';

import { PageBody, PageIsland } from '@/components/app/page-kit/PageKit';
import { FeedbackSection } from '@/components/app/stats/FeedbackSection';

export default function FeedbackPage() {
  const { t } = useTranslation();
  const [params] = useSearchParams();
  const source = params.get('source');
  return (
    <div className="min-h-full">
      <SEOHead title={feedbackPage.title} description={feedbackPage.description} url="https://riftn.com/feedback" />
      <PageIsland title={t('stats.feedback.title', 'Feedback')} icon="messages" />
      <PageBody>
        <FeedbackSection source={source === 'converter' || source === 'migration' ? source : undefined} />
      </PageBody>
    </div>
  );
}
