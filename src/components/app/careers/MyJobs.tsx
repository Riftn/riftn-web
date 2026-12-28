/** A company's own jobs: who applied, change, close or open again. */
import { useState } from 'react';
import { initialOf } from '@/lib/person-name';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { Share2 } from 'lucide-react';
import { toast } from 'sonner';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Drawer, DrawerContent, DrawerDescription, DrawerHeader, DrawerTitle } from '@/components/ui/drawer';
import { KitButton, PageSection } from '@/components/app/page-kit/PageKit';
import { ShareEntityDrawer } from '@/components/app/ShareEntityDrawer';
import { openDmDock } from '@/hooks/use-dm-dock';
import { getApplicants, setJobOpen, type MyJob } from '@/lib/api/dehub/careers';
import { careersError, jobFacts } from '@/lib/careers';
import { jobPath } from '@/lib/careers-links';
import { formatCount } from '@/lib/format-count';
import { buildAvatarUrl } from '@/lib/media-url';
import { PageRowsLoading } from '@/components/app/page-kit/PageRowsLoading';
import { LoadFailed } from '@/components/app/LoadFailed';

function Applicants({ job, onClose }: { job: MyJob; onClose: () => void }) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(true);
  const { data: people = [], isLoading, isLoadingError, refetch } = useQuery({ queryKey: ['careers', 'applicants', job.id], queryFn: () => getApplicants(job.id) });
  return (
    <Drawer open={open} onOpenChange={setOpen} onAnimationEnd={(isOpen) => { if (!isOpen) onClose(); }}>
      <DrawerContent column glass className="max-h-[88dvh]">
        <DrawerHeader className="text-left">
          <DrawerTitle className="text-white">{job.title}</DrawerTitle>
          <DrawerDescription className="sr-only">{t('careers.applicantsHint', 'Message someone to set up the interview, then call them on Riftn video from that chat.')}</DrawerDescription>
        </DrawerHeader>
        <div className="overflow-y-auto pb-6">
          {isLoading && <PageRowsLoading rows={4} label={t('common.loading', 'Loading...')} className="px-4 py-4" />}
          {isLoadingError && <LoadFailed icon="careers" onRetry={refetch} size="drawer" />}
          <ul className="careers-list text-white">
            {people.map((person) => (
              <li key={person.id} className="careers-job">
                <div className="careers-job-top">
                  <Avatar className="size-10 shrink-0">
                    <AvatarImage src={buildAvatarUrl(person.address, person.avatarImageUrl)} alt="" className="object-cover" />
                    <AvatarFallback className="bg-white/10 text-white">{initialOf(person.name)}</AvatarFallback>
                  </Avatar>
                  <div className="careers-row-text">
                    <p className="careers-job-title">{person.name}</p>
                    {person.username && <Link to={`/${person.username}`} className="careers-muted underline underline-offset-2">@{person.username}</Link>}
                  </div>
                  <KitButton onClick={() => { setOpen(false); openDmDock({ address: person.address }); }}>{t('careers.message', 'Message')}</KitButton>
                </div>
                <p className="careers-job-text">{person.message}</p>
                {person.link && <a href={person.link} target="_blank" rel="noopener noreferrer nofollow ugc" className="careers-muted mt-2 inline-block break-all underline underline-offset-2">{person.link}</a>}
              </li>
            ))}
          </ul>
        </div>
      </DrawerContent>
    </Drawer>
  );
}

export function MyJobs({ company, jobs, onEdit }: { company: string; jobs: MyJob[]; onEdit: (job: MyJob) => void }) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const [showing, setShowing] = useState<MyJob | null>(null);
  const [sharing, setSharing] = useState<MyJob | null>(null);
  const [shareOpen, setShareOpen] = useState(false);
  const toggle = useMutation({
    mutationFn: (job: MyJob) => setJobOpen(job.id, !job.live),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['careers'] }),
    onError: (error) => toast.error(careersError(t, error)),
  });
  return (
    <PageSection flush className="careers-mine" title={t('careers.yourJobs', 'Your jobs')}>
      <ul className="careers-list text-white">
        {jobs.map((job) => (
          <li key={job.id} className="careers-job">
            <div className="careers-job-top">
              <div className="careers-row-text">
                <p className="careers-job-title">{job.title}</p>
                <p className="careers-muted">{jobFacts(t, job)}</p>
                {job.live && (
                  <button type="button" className="careers-job-link" aria-label={`${t('careers.share', 'Share')} ${job.title}`} onClick={() => { setSharing(job); setShareOpen(true); }}>
                    <span>riftn.com{jobPath(company, job)}</span><Share2 aria-hidden />
                  </button>
                )}
              </div>
              <span className="careers-status">{job.live ? t('careers.open') : t('careers.closed', 'Closed')}</span>
            </div>
            <div className="careers-actions mt-3">
              <KitButton variant={job.applicants ? 'primary' : 'quiet'} disabled={!job.applicants} onClick={() => setShowing(job)}>
                {t('careers.applicants', { defaultValue: 'Applicants: {{total}}', total: formatCount(job.applicants) })}
              </KitButton>
              <KitButton variant="quiet" onClick={() => onEdit(job)}>{t('careers.edit', 'Edit')}</KitButton>
              <KitButton variant="quiet" disabled={toggle.isPending} onClick={() => toggle.mutate(job)}>
                {job.live ? t('careers.closeJob', 'Close') : t('careers.reopenJob', 'Open again')}
              </KitButton>
            </div>
          </li>
        ))}
      </ul>
      {sharing && <ShareEntityDrawer open={shareOpen} onOpenChange={setShareOpen} url={`https://riftn.com${jobPath(company, sharing)}`} shareTitle={sharing.title} />}
      {showing && <Applicants key={showing.id} job={showing} onClose={() => setShowing(null)} />}
    </PageSection>
  );
}
