import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { SEOHead } from '@/components/SEOHead';
import { useLanguage } from '@/contexts/LanguageContext';

/** A docs address no page has. */
const DocsNotFound = () => {
  const { t: _copy } = useTranslation();
  const { t } = useLanguage();
  return (
    <div className="space-y-6">
      <SEOHead title={`${_copy('notFound.title')} | Riftn`} description={_copy('notFound.title')} noindex noCanonical />
      <h1 className="text-4xl font-bold text-foreground">{_copy('notFound.title')}</h1>
      <Link to="/docs" className="inline-flex min-h-11 items-center font-medium text-foreground underline underline-offset-4">
        {t('home.ourDocs')}
      </Link>
    </div>
  );
};

export default DocsNotFound;
