/**
 * Careers (riftn.com/jobs)
 * ========================
 * Every company with open jobs, Riftn first. Each row opens that company's own
 * "Careers at" page.
 */
import { Link, useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { ChevronRight } from 'lucide-react';
import { SEOHead } from '@/components/SEOHead';
import { KitButton, PageBody, PageIsland, PageSection } from '@/components/app/page-kit/PageKit';
import { CompanyLogo, InterviewNote, RIFTN_SLUG, VerifiedTick } from '@/components/app/careers/CareersParts';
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
      <PageIsland icon="careers" title={title} subtitle={t('careers.pageSubtitle', 'Jobs at Riftn and verified companies')} />
      <PageBody measure className="mx-auto space-y-3">
        <PageSection flush>
          <ul className="careers-list text-white">
            <li>
              <Link to={`/careers/${RIFTN_SLUG}`} className="careers-row">
                <CompanyLogo company="riftn" />
                <span className="careers-row-text">
                  <span className="careers-row-title"><span>{t('careers.title')}</span><VerifiedTick /></span>
                  <span className="careers-muted">{roles(RIFTN_ROLES)}</span>
                </span>
                <ChevronRight className="size-5 shrink-0 opacity-70 rtl:rotate-180" aria-hidden />
              </Link>
            </li>
            {companies.map((company) => (
              <li key={company.id}>
                <Link to={`/careers/${company.slug}`} className="careers-row">
                  <CompanyLogo company={company} />
                  <span className="careers-row-text">
                    <span className="careers-row-title">
                      <span>{t('careers.careersAt', { defaultValue: 'Careers at {{company}}', company: company.name })}</span><VerifiedTick />
                    </span>
                    <span className="careers-muted">{company.domain} · {roles(company.openRoles)}</span>
                  </span>
                  <ChevronRight className="size-5 shrink-0 opacity-70 rtl:rotate-180" aria-hidden />
                </Link>
              </li>
            ))}
          </ul>
        </PageSection>
        <InterviewNote />
        {/* Only once the server can take a job. */}
        {isSuccess && (
          <PageSection className="space-y-3 text-white">
            <p className="text-[15px] font-semibold">{t('careers.hiringTitle', 'Hiring?')}</p>
            <p className="careers-muted">{t('careers.hiringBody', 'Confirm your work email and your company gets its own Careers page with a link to share. Free.')}</p>
            <KitButton className="w-full" onClick={() => navigate('/jobs/post')}>{t('careers.postJob', 'Post a job')}</KitButton>
          </PageSection>
        )}
      </PageBody>
    </div>
  );
}
