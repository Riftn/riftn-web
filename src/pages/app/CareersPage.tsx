/**
 * Careers (riftn.com/jobs)
 * ========================
 * Riftn's own jobs in the large picture, then every company that is hiring.
 * Each one opens that company's own "Careers at" page.
 */
import { Link, useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import Plus from '@/components/ui/cut-icons/add';
import { SEOHead } from '@/components/SEOHead';
import { KitButton } from '@/components/app/page-kit/PageKit';
import { ShowAction, ShowHero, ShowLine, ShowPage, ShowShelf } from '@/components/app/page-kit/Showroom';
import { CompanyCover, CompanyLogo, InterviewInfo, RIFTN_SLUG, VerifiedTick } from '@/components/app/careers/CareersParts';
import { RIFTN_ROLES } from '@/components/app/careers/RiftnRoles';
import { getCompanies } from '@/lib/api/dehub/careers';

export default function CareersPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { data: companies = [], isSuccess } = useQuery({ queryKey: ['careers', 'companies'], queryFn: getCompanies, staleTime: 60_000, retry: 1 });
  const title = t('careers.pageTitle', 'Careers');
  const roles = (total: number) => t('careers.openRoles', { defaultValue: 'Open roles: {{total}}', total });

  return (
    <div className="min-h-screen">
      <SEOHead
        title={t('copy.90f2963ac688', { defaultValue: 'Careers: Join the Riftn Team' })}
        description={t('copy.55075065cfc5', { defaultValue: 'Join the team building the future of decentralized media. Explore open positions at Riftn and help shape Web3 social.' })}
        url="https://riftn.com/jobs"
        jsonLd={{ '@context': 'https://schema.org', '@type': 'WebPage', name: 'Careers at Riftn', url: 'https://riftn.com/jobs', description: t('copy.668281a1d0d0', { defaultValue: 'Open positions at Riftn, building the future of decentralized media.' }), isPartOf: { '@type': 'WebSite', name: 'Riftn', url: 'https://riftn.com' } }}
      />
      <h1 className="sr-only">{title}</h1>
      <ShowPage
        icon="careers"
        title={title}
        actions={isSuccess && <ShowAction label={t('careers.postJob', 'Post a job')} onClick={() => navigate('/jobs/post')}><Plus /></ShowAction>}
      >
        <ShowHero
          label={t('careers.workAtRiftn', 'Work at Riftn')}
          slides={[{
            id: RIFTN_SLUG,
            cover: <CompanyCover slug={RIFTN_SLUG} />,
            content: (
              <>
                <CompanyLogo company="riftn" />
                <h2>{t('careers.workAtRiftn', 'Work at Riftn')}</h2>
                <p>{roles(RIFTN_ROLES)}. {t('careers.interviewsOnVideo', 'Interviews happen on Riftn video.')}</p>
                <InterviewInfo>
                  <KitButton onClick={() => navigate(`/careers/${RIFTN_SLUG}`)}>{t('careers.seeRoles', 'See roles')}</KitButton>
                </InterviewInfo>
              </>
            ),
          }]}
        />
        {companies.length > 0 && (
          <ShowShelf wide title={t('careers.companiesHiring', 'Companies hiring')}>
            {companies.map((company) => (
              <Link key={company.id} to={`/careers/${company.slug}`} className="show-tile">
                <span className="show-art" data-wide data-keep-dark>
                  <CompanyCover slug={company.slug} />
                  <span className="careers-tile-logo"><CompanyLogo company={company} /></span>
                </span>
                <span className="show-tile-words">
                  <span className="careers-row-title"><span>{company.name}</span><VerifiedTick /></span>
                  <span className="show-muted">{roles(company.openRoles)}</span>
                </span>
              </Link>
            ))}
          </ShowShelf>
        )}
        {/* Only once the server can take a job. */}
        {isSuccess && (
          <ShowLine action={<KitButton variant="quiet" onClick={() => navigate('/jobs/post')}>{t('careers.postJob', 'Post a job')}</KitButton>}>
            {t('careers.hiringLine', 'Hiring? Get your own Careers page, free.')}
          </ShowLine>
        )}
      </ShowPage>
    </div>
  );
}
