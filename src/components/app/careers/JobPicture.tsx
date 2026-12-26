/** The picture on a job, shown the way its shared link will look. */
import { useRef, useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { KitButton } from '@/components/app/page-kit/PageKit';
import { uploadJobPicture, type JobDraft } from '@/lib/api/dehub/careers';
import { careersError, jobFacts, jobPictureUrl } from '@/lib/careers';
import { shrinkPhotoForUpload } from '@/lib/photo-upload-prep';
import { CompanyCover } from './CareersParts';

interface JobPictureProps {
  job: JobDraft;
  company: { name: string; slug: string };
  onChange: (imageUrl: string) => void;
}

export function JobPicture({ job, company, onChange }: JobPictureProps) {
  const { t } = useTranslation();
  const input = useRef<HTMLInputElement>(null);
  const [broken, setBroken] = useState('');
  const upload = useMutation({
    mutationFn: async (file: File) => uploadJobPicture(await shrinkPhotoForUpload(file)),
    onSuccess: onChange,
    onError: (error) => toast.error(careersError(t, error)),
  });
  const picture = jobPictureUrl(job.imageUrl, 800);
  return (
    <div className="careers-field">
      <span className="careers-field-label">{t('careers.picture', 'Picture (optional)')}</span>
      <div className="careers-card" data-on-media data-keep-dark>
        <CompanyCover slug={company.slug} />
        {picture && broken !== job.imageUrl && <img src={picture} alt="" onError={() => setBroken(job.imageUrl ?? '')} />}
        <div className="careers-card-words">
          <span>{company.name}</span>
          <strong>{job.title.trim() || t('careers.jobTitle', 'Job title')}</strong>
          <span>{jobFacts(t, { ...job, salary: '' })}</span>
          {job.salary.trim() && <b>{job.salary}</b>}
        </div>
      </div>
      <input
        ref={input}
        type="file"
        accept="image/*"
        className="hidden"
        aria-label={t('careers.addPicture', 'Add a picture')}
        onChange={(event) => {
          const file = event.target.files?.[0];
          event.target.value = '';
          if (file) upload.mutate(file);
        }}
      />
      <div className="careers-actions">
        <KitButton variant="quiet" disabled={upload.isPending} onClick={() => input.current?.click()}>
          {upload.isPending ? t('careers.pictureUploading', 'Uploading...') : job.imageUrl ? t('careers.changePicture', 'Change picture') : t('careers.addPicture', 'Add a picture')}
        </KitButton>
        {job.imageUrl && !upload.isPending && <KitButton variant="quiet" onClick={() => onChange('')}>{t('careers.removePicture', 'Remove')}</KitButton>}
      </div>
      <span className="careers-muted">{t('careers.pictureHint', 'This is how the job looks when its link is shared.')}</span>
    </div>
  );
}
