/** One job on its own page (riftn.com/careers/<company>/<job>), under a link anyone can read. */
import { useEffect, useState } from 'react';
import { Link, Navigate, useNavigate, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { Share2 } from 'lucide-react';
import { SEOHead } from '@/components/SEOHead';
import { ShareEntityDrawer } from '@/components/app/ShareEntityDrawer';
import { KitButton, PageEmpty, PageSection } from '@/components/app/page-kit/PageKit';
import { ShowAction, ShowPage } from '@/components/app/page-kit/Showroom';
import { ApplyDrawer } from '@/components/app/careers/ApplyDrawer';
import { CompanyCover, CompanyLogo, InterviewNote, RIFTN_SLUG, VerifiedTick } from '@/components/app/careers/CareersParts';
import { useAuth } from '@/contexts/AuthContext';
import { getAppliedJobs, getCompany } from '@/lib/api/dehub/careers';
import { jobFacts, jobPictureUrl } from '@/lib/careers';
import { findJob, jobCardUrl, jobPath } from '@/lib/careers-links';
import { LoadFailed } from '@/components/app/LoadFailed';

export default function JobPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { slug: rawSlug = '', job: rawJob = '' } = useParams<{ slug: string; job: string }>();
  const slug = rawSlug.toLowerCase();
  const { isAuthenticated, openLoginModal, walletAddress } = useAuth();
  const [applying, setApplying] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);
  const [brokenPicture, setBrokenPicture] = useState('');
  const { data: company, error, isLoading, isFetching, refetch } = useQuery({
    queryKey: ['careers', 'company', slug],
    queryFn: () => getCompany(slug),
    enabled: slug !== RIFTN_SLUG,
    retry: (tries, failure) => (failure as { errorCode?: string }).errorCode !== 'NOT_FOUND' && tries < 2,
  });
  const { data: applied = [] } = useQuery({
    queryKey: ['careers', 'applied', walletAddress], queryFn: getAppliedJobs, enabled: isAuthenticated, staleTime: 60_000,
  });
  const job = company && findJob(company.jobs, rawJob);
  const path = job ? jobPath(slug, job) : `/careers/${slug}/${rawJob}`;

  // A renamed job keeps its old links; they settle on the current one.
  useEffect(() => {
    if (job && path !== `/careers/${rawSlug}/${rawJob}`) navigate(path, { replace: true });
  }, [job, path, rawSlug, rawJob, navigate]);

  // Riftn's own roles are on one page.
  if (slug === RIFTN_SLUG) return <Navigate to="/careers/riftn" replace />;

  const missing = (error as { errorCode?: string } | null)?.errorCode === 'NOT_FOUND';
  const title = job ? t('careers.jobAt', { defaultValue: '{{title}} at {{company}}', title: job.title, company: company.name }) : t('careers.pageTitle', 'Careers');
  const picture = job ? jobPictureUrl(job.imageUrl, 420) : null;
  const url = `https://riftn.com${path}`;
  const done = !!job && applied.includes(job.id);

  return (
    <div className="min-h-screen">
      <SEOHead
        title={`${title} | Riftn`}
        description={job ? `${jobFacts(t, job)}. ${job.description.slice(0, 120)}` : undefined}
        url={url}
        image={job ? jobCardUrl(slug, job) : undefined}
        noindex={!job}
      />
      <h1 className="sr-only">{title}</h1>
      <ShowPage
        className="[overflow-wrap:anywhere]"
        back
        backFallback={company ? `/careers/${slug}` : '/jobs'}
        icon="careers"
        title={job?.title ?? company?.name ?? t('careers.pageTitle', 'Careers')}
        actions={job && <ShowAction label={t('careers.share', 'Share')} onClick={() => setShareOpen(true)}><Share2 /></ShowAction>}
      >
        {isLoading && (
          <div className="careers-post" aria-hidden>
            <div className="careers-post-picture theme-skeleton animate-pulse" />
            <div data-scene-pane className="careers-post-words space-y-2">
              <div className="theme-skeleton h-6 w-3/5 animate-pulse rounded" />
              <div className="theme-skeleton h-4 w-2/5 animate-pulse rounded" />
            </div>
            <div className="theme-skeleton col-span-full h-[42px] w-full animate-pulse rounded-[10px] lg:col-span-1 lg:col-start-2 lg:w-32" />
            <div className="careers-post-more"><PageSection><div className="space-y-3">{[34, 96, 90, 94, 60].map((width) => <div key={width} className="theme-skeleton h-3 rounded" style={{ width: `${width}%` }} />)}</div></PageSection></div>
          </div>
        )}
        {error && !company && !missing && (
          <LoadFailed icon="careers" size="section" onRetry={refetch} busy={isFetching} />
        )}
        {missing && (
          <PageEmpty
            icon="careers"
            title={t('careers.noCompany', 'No company here')}
            body={t('careers.noCompanyBody', 'The link may be wrong, or the company left.')}
            action={<KitButton variant="quiet" onClick={() => navigate('/jobs')}>{t('careers.allCompanies', 'See all companies')}</KitButton>}
          />
        )}
        {company && !job && (
          <PageEmpty
            icon="careers"
            title={t('careers.jobGone', 'This job is closed')}
            body={t('careers.jobGoneBody', { defaultValue: 'See what else is open at {{company}}.', company: company.name })}
            action={<KitButton variant="quiet" onClick={() => navigate(`/careers/${slug}`)}>{t('careers.allJobs', 'See all jobs')}</KitButton>}
          />
        )}
        {company && job && (
          <>
            <div className="careers-post">
              <div className="careers-post-picture">
                {picture && brokenPicture !== job.imageUrl
                  ? <img src={picture} alt="" onError={() => setBrokenPicture(job.imageUrl ?? '')} />
                  : <CompanyCover slug={slug} />}
              </div>
              <div data-scene-pane className="careers-post-words text-white">
                <h2>{job.title}</h2>
                <p>{jobFacts(t, job)}</p>
              </div>
              <KitButton className="careers-post-apply" disabled={done} onClick={() => (isAuthenticated ? setApplying(true) : openLoginModal())}>
                {done ? t('careers.appliedLabel', 'Applied') : t('careers.apply', 'Apply')}
              </KitButton>
              <div className="careers-post-more">
                <PageSection className="pb-4 text-white">
                  <h2 className="careers-about">{t('careers.description', 'About the job')}</h2>
                  <p className="careers-job-text">{job.description}</p>
                </PageSection>
                <PageSection flush>
                  <Link to={`/careers/${slug}`} className="careers-row text-white">
                    <CompanyLogo company={company} />
                    <span className="careers-row-text">
                      <span className="careers-row-title"><span>{company.name}</span><VerifiedTick /></span>
                      <span className="careers-muted">{t('careers.allJobs', 'See all jobs')}</span>
                    </span>
                  </Link>
                </PageSection>
              </div>
            </div>
            <InterviewNote anywhere={!job.riftnInterview} />
          </>
        )}
      </ShowPage>
      {applying && company && job && <ApplyDrawer job={job} companyName={company.name} onClose={() => setApplying(false)} />}
      <ShareEntityDrawer open={shareOpen} onOpenChange={setShareOpen} url={url} shareTitle={title} />
    </div>
  );
}
