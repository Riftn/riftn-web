/** "Careers at [Company]" (riftn.com/careers/<company>): only that company's jobs. */
import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { Share2 } from 'lucide-react';
import { SEOHead } from '@/components/SEOHead';
import { AppState } from '@/components/app/AppState';
import { ShareEntityDrawer } from '@/components/app/ShareEntityDrawer';
import { KitButton, PageEmpty, PageSection } from '@/components/app/page-kit/PageKit';
import { ShowAction, ShowEmpty, ShowHero, ShowPage } from '@/components/app/page-kit/Showroom';
import { ApplyDrawer } from '@/components/app/careers/ApplyDrawer';
import { CompanyCover, CompanyLogo, InterviewNote, RIFTN_SLUG, VerifiedTick } from '@/components/app/careers/CareersParts';
import { RiftnRoles } from '@/components/app/careers/RiftnRoles';
import { useAuth } from '@/contexts/AuthContext';
import { getAppliedJobs, getCompany, type Job } from '@/lib/api/dehub/careers';
import { jobFacts } from '@/lib/careers';
import { jobPath } from '@/lib/careers-links';

/** Long posts open on a tap, so a page of jobs stays a list. */
const PREVIEW = 220;

function JobItem({ company, job, applied, onApply }: { company: string; job: Job; applied: boolean; onApply: () => void }) {
  const { t } = useTranslation();
  const long = job.description.length > PREVIEW;
  const [open, setOpen] = useState(false);
  return (
    <li className="careers-job">
      <div className="careers-job-top">
        <div className="careers-row-text">
          <h2 className="careers-job-title"><Link to={jobPath(company, job)}>{job.title}</Link></h2>
          <p className="careers-muted">{jobFacts(t, job)}</p>
        </div>
        <KitButton variant={applied ? 'quiet' : 'primary'} disabled={applied} onClick={onApply}>
          {applied ? t('careers.appliedLabel', 'Applied') : t('careers.apply', 'Apply')}
        </KitButton>
      </div>
      <p className="careers-job-text">{open || !long ? job.description : `${job.description.slice(0, PREVIEW).trimEnd()}…`}</p>
      {long && (
        <button type="button" className="careers-more" aria-expanded={open} onClick={() => setOpen(!open)}>
          {open ? t('careers.showLess', 'Show less') : t('careers.readMore', 'Read more')}
        </button>
      )}
    </li>
  );
}

export default function CompanyCareersPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { slug = '' } = useParams<{ slug: string }>();
  const ours = slug.toLowerCase() === RIFTN_SLUG;
  const { isAuthenticated, openLoginModal, walletAddress } = useAuth();
  const [applyTo, setApplyTo] = useState<Job | null>(null);
  const [shareOpen, setShareOpen] = useState(false);
  const { data: company, error, isLoading, isFetching, refetch } = useQuery({
    queryKey: ['careers', 'company', slug.toLowerCase()],
    queryFn: () => getCompany(slug),
    enabled: !ours,
    retry: (tries, failure) => (failure as { errorCode?: string }).errorCode !== 'NOT_FOUND' && tries < 2,
  });
  const { data: applied = [] } = useQuery({
    queryKey: ['careers', 'applied', walletAddress], queryFn: getAppliedJobs, enabled: !ours && isAuthenticated, staleTime: 60_000,
  });

  const name = ours ? 'Riftn' : company?.name;
  const title = name ? t('careers.careersAt', { defaultValue: 'Careers at {{company}}', company: name }) : t('careers.pageTitle', 'Careers');
  const url = `https://riftn.com/careers/${slug.toLowerCase()}`;
  const missing = (error as { errorCode?: string } | null)?.errorCode === 'NOT_FOUND';
  const description = ours
    ? t('careers.riftnDescription', 'Open roles at Riftn, the social network owned by the people on it. Remote, flexible hours.')
    : t('careers.companyDescription', { defaultValue: 'Open jobs at {{company}}. Apply with your Riftn account and interview on Riftn video.', company: name ?? '' });

  return (
    <div className="min-h-screen">
      <SEOHead title={`${title} | Riftn`} description={description} url={url} noindex={!ours && !company?.jobs.length} />
      <h1 className="sr-only">{title}</h1>
      <ShowPage
        className="[overflow-wrap:anywhere]"
        back
        backFallback="/jobs"
        icon="careers"
        title={title}
        subtitle={ours && t('careers.subtitle')}
        actions={name && <ShowAction label={t('careers.share', 'Share')} onClick={() => setShareOpen(true)}><Share2 /></ShowAction>}
      >
        {ours && <RiftnRoles />}
        {!ours && isLoading && (
          <PageSection className="h-40 animate-pulse" aria-hidden><span className="sr-only">{t('common.loading', 'Loading...')}</span></PageSection>
        )}
        {!ours && error && (missing ? (
          <PageEmpty
            icon="careers"
            title={t('careers.noCompany', 'No company here')}
            body={t('careers.noCompanyBody', 'The link may be wrong, or the company left.')}
            action={<KitButton variant="quiet" onClick={() => navigate('/jobs')}>{t('careers.allCompanies', 'See all companies')}</KitButton>}
          />
        ) : (
          <AppState kind="error" icon="careers" title={t('common.somethingWentWrong')} primaryAction={{ label: t('common.retry'), onClick: () => void refetch(), loading: isFetching }} />
        ))}
        {company && (
          <>
            <ShowHero
              label={company.name}
              slides={[{
                id: company.id,
                cover: <CompanyCover slug={company.slug} />,
                content: (
                  <>
                    <CompanyLogo company={company} />
                    <h2>{company.name}</h2>
                    <p>
                      {t('careers.confirmedDomain', { defaultValue: 'Email confirmed at {{domain}}', domain: company.domain })}
                      {company.username && <> · <Link to={`/${company.username}`} className="underline underline-offset-2">@{company.username}</Link></>}
                    </p>
                  </>
                ),
              }]}
            />
            {company.jobs.length ? (
              <PageSection flush>
                <ul className="careers-list text-white">
                  {company.jobs.map((job) => (
                    <JobItem key={job.id} company={company.slug} job={job} applied={applied.includes(job.id)} onApply={() => (isAuthenticated ? setApplyTo(job) : openLoginModal())} />
                  ))}
                </ul>
              </PageSection>
            ) : (
              <ShowEmpty small object="suitcase" title={t('careers.noJobs', 'No open jobs right now')} body={t('careers.noJobsBody', 'Check back soon.')} />
            )}
          </>
        )}
        {(ours || company) && <InterviewNote anywhere={!!company?.jobs.length && company.jobs.every((job) => !job.riftnInterview)} />}
      </ShowPage>
      {applyTo && company && <ApplyDrawer key={applyTo.id} job={applyTo} companyName={company.name} onClose={() => setApplyTo(null)} />}
      <ShareEntityDrawer open={shareOpen} onOpenChange={setShareOpen} url={url} shareTitle={title} />
    </div>
  );
}
