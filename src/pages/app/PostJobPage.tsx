/**
 * Post a job (riftn.com/jobs/post)
 * ================================
 * Three steps the first time: your company and work email, the code we send
 * there, then the job. After that the page is where a company runs its jobs.
 */
import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { Check, Copy, Link2 } from 'lucide-react';
import { toast } from 'sonner';
import { SEOHead } from '@/components/SEOHead';
import { LoadFailed } from '@/components/app/LoadFailed';
import { KitButton, PageEmpty, PageSection } from '@/components/app/page-kit/PageKit';
import { ShowPage } from '@/components/app/page-kit/Showroom';
import { Field, InterviewNote } from '@/components/app/careers/CareersParts';
import { JobForm } from '@/components/app/careers/JobForm';
import { MyJobs } from '@/components/app/careers/MyJobs';
import { useAuth } from '@/contexts/AuthContext';
import { useDraftState } from '@/hooks/use-draft-state';
import { confirmCompany, editJob, getMyCareers, postJob, sendWorkEmailCode, type JobDraft, type MyJob } from '@/lib/api/dehub/careers';
import { EMPTY_JOB, careersError } from '@/lib/careers';
import { nextJobSlug } from '@/lib/careers-links';
import '@/components/app/careers/careers.css';

function Steps({ step }: { step: 1 | 2 | 3 }) {
  const { t } = useTranslation();
  const names = [t('careers.stepCompany', 'Your company'), t('careers.stepCheck', 'Check your company'), t('careers.stepJob', 'The job')];
  return (
    <div className="space-y-2 px-1 text-white">
      <div className="careers-steps" aria-hidden>{names.map((name, index) => <span key={name} data-on={index < step} />)}</div>
      <p className="careers-muted">{t('careers.step', { defaultValue: 'Step {{step}} of 3 · {{name}}', step, name: names[step - 1] })}</p>
    </div>
  );
}

function ShareLink({ link }: { link: string }) {
  const { t } = useTranslation();
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(`https://${link}`);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1500);
    } catch { toast.error(t('careers.errGeneric', 'Something went wrong. Try again.')); }
  };
  return (
    <PageSection className="space-y-1.5 text-white">
      <p className="careers-muted">{t('careers.shareLink', 'Your share link')}</p>
      <div className="flex items-center justify-between gap-3">
        <p className="careers-link"><Link2 className="size-4 shrink-0" aria-hidden /><span>{link}</span></p>
        <button type="button" onClick={copy} aria-label={t('careers.copyLink', 'Copy link')} className="flex size-11 shrink-0 items-center justify-center text-white">
          {copied ? <Check className="size-5" /> : <Copy className="size-5" />}
        </button>
      </div>
    </PageSection>
  );
}

export default function PostJobPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { isAuthenticated, openLoginModal, walletAddress } = useAuth();
  const mineKey = ['careers', 'mine', walletAddress];
  const { data: mine, isLoading, isLoadingError, isFetching, refetch } = useQuery({ queryKey: mineKey, queryFn: getMyCareers, enabled: isAuthenticated });

  const [company, setCompany] = useDraftState('careers:company', { name: '', email: '' });
  const [sent, setSent] = useState<{ email: string; domain: string; link: string } | null>(null);
  const [code, setCode] = useState('');
  const [draft, setDraft] = useDraftState<JobDraft>('careers:job', EMPTY_JOB);
  const [editing, setEditing] = useState<MyJob | null>(null);
  const [writing, setWriting] = useState(false);

  const failed = (error: unknown) => toast.error(careersError(t, error));
  const send = useMutation({
    mutationFn: () => sendWorkEmailCode(company.email.trim()),
    onSuccess: (answer) => { setSent({ ...answer, email: company.email.trim() }); setCode(''); },
    onError: failed,
  });
  const confirm = useMutation({
    mutationFn: () => confirmCompany({ email: sent!.email, code, name: company.name.trim() }),
    onSuccess: (answer) => { queryClient.setQueryData(mineKey, answer); setWriting(true); setSent(null); setCompany.clear(); },
    onError: failed,
  });
  const save = useMutation({
    mutationFn: () => (editing ? editJob(editing.id, editing) : postJob(draft)),
    onSuccess: () => {
      toast.success(editing ? t('careers.jobSaved', 'Job saved') : t('careers.jobPosted', 'Your job is up'));
      if (!editing) setDraft.complete(draft, EMPTY_JOB);
      setEditing(null);
      setWriting(false);
      void queryClient.invalidateQueries({ queryKey: ['careers'] });
    },
    onError: failed,
  });

  const title = t('careers.postJob', 'Post a job');
  const theCompany = mine?.company;
  const firstJob = !!theCompany && mine.jobs.length === 0;
  const showForm = !!theCompany && (writing || firstJob || !!editing);
  // An edited job keeps its link until its title changes.
  const saved = editing && mine?.jobs.find((job) => job.id === editing.id);
  const slug = saved?.slug && saved.title === editing.title.trim()
    ? saved.slug
    : nextJobSlug((editing ?? draft).title, (mine?.jobs ?? []).filter((job) => job.id !== editing?.id));
  const readyToSend = company.name.trim().length >= 2 && /^\S+@\S+\.\S+$/.test(company.email.trim());
  const submitCompany = (event: FormEvent) => { event.preventDefault(); if (readyToSend && !send.isPending) send.mutate(); };
  const submitCode = (event: FormEvent) => { event.preventDefault(); if (code.length === 6 && !confirm.isPending) confirm.mutate(); };

  return (
    <div className="min-h-screen">
      <SEOHead title={t('careers.postSeoTitle', 'Post a job on Riftn')} description={t('careers.hiringBody', 'Confirm your work email and your company gets its own Careers page with a link to share. Free.')} url="https://riftn.com/jobs/post" noindex />
      <h1 className="sr-only">{title}</h1>
      <ShowPage back backFallback="/jobs" icon="careers" title={title} subtitle={theCompany?.name} className="max-w-2xl">
        {!isAuthenticated && (
          <PageEmpty
            icon="careers"
            title={t('careers.hiringTitle', 'Hiring?')}
            body={t('careers.hiringBody', 'Confirm your work email and your company gets its own Careers page with a link to share. Free.')}
            action={<KitButton onClick={() => openLoginModal()}>{t('careers.signIn', 'Sign in to post')}</KitButton>}
          />
        )}
        {isAuthenticated && isLoading && (
          <PageSection aria-hidden>
            <div className="space-y-4">
              {[24, 32, 28].map((width) => (
                <div key={width} className="space-y-2">
                  <div className="theme-skeleton h-3 rounded" style={{ width: `${width}%` }} />
                  <div className="theme-skeleton h-11 rounded-xl" />
                </div>
              ))}
            </div>
          </PageSection>
        )}
        {isAuthenticated && isLoadingError && (
          <LoadFailed icon="careers" size="section" onRetry={refetch} busy={isFetching} />
        )}

        {mine && !theCompany && !sent && (
          <>
            <Steps step={1} />
            <PageSection>
              <form onSubmit={submitCompany} className="careers-form text-white">
                <Field label={t('careers.companyName', 'Company name')}>
                  <input value={company.name} maxLength={60} autoComplete="organization" onChange={(event) => setCompany({ ...company, name: event.target.value })} />
                </Field>
                <Field label={t('careers.workEmail', 'Work email')} hint={t('careers.workEmailHint', "On your company's own domain. We send a code there. Gmail and other free emails can't post jobs.")}>
                  <input type="email" value={company.email} maxLength={254} autoComplete="email" autoCapitalize="none" placeholder={t('careers.workEmailExample', 'info@yourcompany.com')} onChange={(event) => setCompany({ ...company, email: event.target.value })} />
                </Field>
                <KitButton type="submit" disabled={!readyToSend || send.isPending}>{send.isPending ? t('careers.sending', 'Sending...') : t('careers.sendCode', 'Send code')}</KitButton>
              </form>
            </PageSection>
            <InterviewNote />
          </>
        )}

        {mine && !theCompany && sent && (
          <>
            <Steps step={2} />
            <PageSection>
              <form onSubmit={submitCode} className="careers-form text-white">
                <Field
                  label={t('careers.codeLabel', { defaultValue: 'Code sent to {{email}}', email: sent.email })}
                  hint={<span className="flex items-center gap-1.5"><Check className="size-4 shrink-0" aria-hidden />{t('careers.emailMatches', { defaultValue: 'Email matches {{domain}}', domain: sent.domain })}</span>}
                >
                  <input value={code} inputMode="numeric" autoComplete="one-time-code" maxLength={6} placeholder="000000" onChange={(event) => setCode(event.target.value.replace(/\D/g, '').slice(0, 6))} />
                </Field>
                <div className="careers-actions">
                  <KitButton variant="quiet" onClick={() => setSent(null)}>{t('careers.changeEmail', 'Change email')}</KitButton>
                  <KitButton type="submit" disabled={code.length !== 6 || confirm.isPending}>{confirm.isPending ? t('careers.checking', 'Checking...') : t('careers.next', 'Next')}</KitButton>
                </div>
              </form>
            </PageSection>
            <ShareLink link={sent.link} />
            <InterviewNote />
          </>
        )}

        {theCompany && firstJob && <Steps step={3} />}
        {theCompany && showForm && (
          <PageSection>
            <JobForm
              company={theCompany}
              slug={slug}
              job={editing ?? draft}
              onChange={(job) => (editing ? setEditing({ ...editing, ...job }) : setDraft(job))}
              onSubmit={() => save.mutate()}
              onCancel={firstJob ? undefined : () => { setEditing(null); setWriting(false); }}
              saving={save.isPending}
              editing={!!editing}
              canSkipVideo={mine.canSkipVideo}
            />
          </PageSection>
        )}
        {theCompany && !showForm && (
          <>
            <MyJobs company={theCompany.slug} jobs={mine.jobs} onEdit={(job) => { setEditing(job); window.scrollTo({ top: 0 }); }} />
            <div className="careers-actions pt-3">
              <KitButton variant="quiet" onClick={() => navigate(`/careers/${theCompany.slug}`)}>{t('careers.seePage', 'See your page')}</KitButton>
              <KitButton onClick={() => setWriting(true)}>{t('careers.postAnother', 'Post another job')}</KitButton>
            </div>
          </>
        )}
        {theCompany && <ShareLink link={`riftn.com/careers/${theCompany.slug}`} />}
      </ShowPage>
    </div>
  );
}
