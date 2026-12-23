/** The small pieces every Careers page shares. */
import { useId, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { BadgeCheck, Info, Video } from 'lucide-react';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { PageSection } from '@/components/app/page-kit/PageKit';
import { buildAvatarUrl } from '@/lib/media-url';
import type { Company } from '@/lib/api/dehub/careers';
import './careers.css';

/** Riftn sits first in the list, with its own page. */
export const RIFTN_SLUG = 'riftn';

export function CompanyLogo({ company }: { company: Pick<Company, 'name' | 'address' | 'avatarImageUrl'> | 'riftn' }) {
  const ours = company === 'riftn';
  const src = ours ? '/apple-touch-icon.png' : company.address ? buildAvatarUrl(company.address, company.avatarImageUrl) : undefined;
  return (
    <Avatar className="careers-logo">
      <AvatarImage src={src} alt="" className="object-cover" />
      <AvatarFallback className="careers-logo-letter">{(ours ? 'R' : company.name)[0]?.toUpperCase()}</AvatarFallback>
    </Avatar>
  );
}

const COVER_ART = ['16', '14', '43', '11', '05', '21', '28'] as const;
const COVER_TINTS = ['#4a35c9', '#9a4a17', '#0e6b57', '#1f5fa8', '#8a2f5f', '#3d4a63', '#8f2230'] as const;

/** Artwork behind a company, always the same one for the same company. */
export function CompanyCover({ slug }: { slug: string }) {
  const seed = [...slug].reduce((sum, letter) => (sum * 31 + letter.charCodeAt(0)) % 9973, 7);
  const ours = slug === RIFTN_SLUG;
  const art = ours ? '16' : COVER_ART[seed % COVER_ART.length];
  const tint = ours ? '#17171b' : COVER_TINTS[Math.floor(seed / COVER_ART.length) % COVER_TINTS.length];
  return <span className="careers-cover" style={{ backgroundImage: `url(/brand-kit/bg/bg-${art}.jpg)`, backgroundColor: tint }} aria-hidden />;
}

export function VerifiedTick() {
  const { t } = useTranslation();
  const label = t('careers.verified', 'Work email confirmed');
  return <BadgeCheck className="careers-tick" role="img" aria-label={label} />;
}

/** The same note behind a small info button, for the large picture on Careers. */
export function InterviewInfo({ children }: { children: ReactNode }) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const id = useId();
  const title = t('careers.interviewTitle', 'Interview on Riftn video');
  return (
    <>
      <div id={id} className="careers-info" data-open={open || undefined} aria-hidden={!open}>
        <div>
          <p className="careers-note-title">{title}</p>
          <p>{t('careers.interviewBody', 'Verified companies only. Never pay to apply.')}</p>
        </div>
      </div>
      <div className="flex items-center gap-1">
        {children}
        <button type="button" className="careers-info-button" aria-label={title} aria-expanded={open} aria-controls={id} onClick={() => setOpen((was) => !was)}>
          <Info className="size-5" aria-hidden />
        </button>
      </div>
    </>
  );
}

/** Said on every Careers page, because job scams start with a fee or another app. */
export function InterviewNote({ anywhere = false }: { anywhere?: boolean }) {
  const { t } = useTranslation();
  return (
    <PageSection className="careers-note text-white">
      <Video className="size-5 shrink-0" aria-hidden />
      <div>
        <p className="careers-note-title">{anywhere ? t('careers.interviewAnywhere', 'Stay safe') : t('careers.interviewTitle', 'Interview on Riftn video')}</p>
        <p className="careers-muted">{t('careers.interviewBody', 'Verified companies only. Never pay to apply.')}</p>
      </div>
    </PageSection>
  );
}

export function Field({ label, hint, children }: { label: string; hint?: ReactNode; children: ReactNode }) {
  return (
    <label className="careers-field">
      <span className="careers-field-label">{label}</span>
      {children}
      {hint && <span className="careers-muted">{hint}</span>}
    </label>
  );
}
