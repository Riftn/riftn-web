/** Write or change one job. */
import type { FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { KitButton } from '@/components/app/page-kit/PageKit';
import { Switch } from '@/components/ui/switch';
import { EMPLOYMENTS, WORKPLACES, type Employment, type JobDraft, type Workplace } from '@/lib/api/dehub/careers';
import { employmentLabel, jobProblem, workplaceLabel } from '@/lib/careers';
import { Field } from './CareersParts';
import { JobPicture } from './JobPicture';

interface JobFormProps {
  company: { name: string; slug: string };
  /** The end of the job's link. */
  slug: string;
  job: JobDraft;
  onChange: (job: JobDraft) => void;
  onSubmit: () => void;
  onCancel?: () => void;
  saving: boolean;
  /** Changing a job that is already up. */
  editing: boolean;
  /** Shark badge or higher: may interview outside Riftn. */
  canSkipVideo: boolean;
}

export function JobForm({ company, slug, job, onChange, onSubmit, onCancel, saving, editing, canSkipVideo }: JobFormProps) {
  const { t } = useTranslation();
  const set = (change: Partial<JobDraft>) => onChange({ ...job, ...change });
  const problem = jobProblem(job);
  const submit = (event: FormEvent) => { event.preventDefault(); if (!problem && !saving) onSubmit(); };
  return (
    <form onSubmit={submit} className="careers-form text-white">
      <Field label={t('careers.jobTitle', 'Job title')} hint={job.title.trim() ? `${t('careers.jobLink', 'Link')}: riftn.com/careers/${company.slug}/${slug}` : undefined}>
        <input value={job.title} maxLength={80} placeholder={t('careers.jobTitleExample', 'Video editor')} onChange={(event) => set({ title: event.target.value })} />
      </Field>
      <div className="careers-pair">
        <Field label={t('careers.workplace', 'Where')}>
          <select value={job.workplace} onChange={(event) => set({ workplace: event.target.value as Workplace })}>
            {WORKPLACES.map((value) => <option key={value} value={value}>{workplaceLabel(t, value)}</option>)}
          </select>
        </Field>
        <Field label={t('careers.employment', 'Hours')}>
          <select value={job.employment} onChange={(event) => set({ employment: event.target.value as Employment })}>
            {EMPLOYMENTS.map((value) => <option key={value} value={value}>{employmentLabel(t, value)}</option>)}
          </select>
        </Field>
      </div>
      <div className="careers-pair">
        <Field label={job.workplace === 'remote' ? t('careers.locationOptional', 'City or country (optional)') : t('careers.location', 'City or country')}>
          <input value={job.location} maxLength={80} onChange={(event) => set({ location: event.target.value })} />
        </Field>
        <Field label={t('careers.pay', 'Pay (optional)')}>
          <input value={job.salary} maxLength={60} placeholder={t('careers.payExample', '$30 an hour')} onChange={(event) => set({ salary: event.target.value })} />
        </Field>
      </div>
      <Field label={t('careers.description', 'About the job')} hint={problem === 'description' && job.description ? t('careers.descriptionShort', 'Add a little more, at least 30 letters.') : undefined}>
        <textarea value={job.description} maxLength={5000} onChange={(event) => set({ description: event.target.value })} />
      </Field>
      <JobPicture job={job} company={company} onChange={(imageUrl) => set({ imageUrl })} />
      {canSkipVideo ? (
        <label className="careers-switch">
          <span>
            <span className="careers-field-label block">{t('careers.interviewTitle', 'Interview on Riftn video')}</span>
            <span className="careers-muted">{t('careers.skipVideo', 'Your badge lets you turn this off.')}</span>
          </span>
          <Switch checked={job.riftnInterview} onCheckedChange={(riftnInterview) => set({ riftnInterview })} />
        </label>
      ) : (
        <p className="careers-muted">{t('careers.mustInterview', 'You must hold the interview on Riftn video. A Shark badge or higher lets you choose.')}</p>
      )}
      <p className="careers-muted">{t('careers.thirtyDays', 'Jobs close after 30 days. You can open one again with a tap.')}</p>
      <div className="careers-actions">
        {onCancel && <KitButton variant="quiet" onClick={onCancel}>{t('common.cancel', 'Cancel')}</KitButton>}
        <KitButton type="submit" disabled={!!problem || saving}>
          {saving ? t('careers.saving', 'Saving...') : editing ? t('careers.saveJob', 'Save job') : t('careers.publishJob', 'Post job')}
        </KitButton>
      </div>
    </form>
  );
}
