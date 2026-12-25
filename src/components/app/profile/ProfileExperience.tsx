import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import { ChevronDown, ChevronRight } from 'lucide-react';
import Briefcase from '@/components/ui/cut-icons/bounties';
import { Drawer, DrawerContent, DrawerHeader, DrawerTitle } from '@/components/ui/drawer';
import { cn } from '@/lib/utils';
import {
  experienceAccountPath,
  experienceLogoUrl,
  experienceDates,
  headlineEntry,
  readExperience,
  type ExperienceEntry,
} from '@/lib/profile-experience';

/** A company's logo in a rounded square, or a briefcase when it has none. */
export function ExperienceLogo({ logo, company, className }: { logo: string | null; company: string; className?: string }) {
  const [failed, setFailed] = useState(false);
  const src = failed ? null : experienceLogoUrl(logo);
  return (
    <span
      className={cn(
        'flex shrink-0 items-center justify-center overflow-hidden rounded-[6px] border border-white/10 bg-white/[0.06] text-zinc-400',
        className,
      )}
    >
      {src ? (
        <img src={src} alt={company} loading="lazy" decoding="async" onError={() => setFailed(true)} className="h-full w-full object-cover" />
      ) : (
        <Briefcase className="h-[55%] w-[55%]" aria-hidden />
      )}
    </span>
  );
}

/**
 * The jobs line under the bio: the company logos side by side, then the
 * current (or latest) job. Tapping it opens every job with its dates; a job
 * that tagged the company's Riftn account opens that profile.
 */
export function ProfileExperience({ experience, className }: { experience?: unknown; className?: string }) {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const list = readExperience(experience);
  const lead = headlineEntry(list);
  if (!lead) return null;
  const more = list.length - 1;
  const locale = i18n.language || 'en';

  return (
    <>
      <button
        type="button"
        data-profile-experience
        onClick={() => setOpen(true)}
        className={cn('mt-3 flex max-w-full min-w-0 items-center gap-2 text-left text-sm text-zinc-400 transition-colors [@media(hover:hover)]:hover:text-zinc-200', className)}
        aria-label={t('experience.title', { defaultValue: 'Experience' })}
      >
        <span data-experience-logos className="flex shrink-0 items-center gap-1">
          {list.slice(0, 4).map((entry, index) => (
            <ExperienceLogo key={`${entry.company}-${index}`} logo={entry.logo} company={entry.company} className="h-6 w-6" />
          ))}
        </span>
        <span className="min-w-0 truncate">
          {t('experience.at', { defaultValue: '{{title}} at {{company}}', title: lead.title, company: lead.company })}
        </span>
        {more > 0 && <span data-experience-more className="shrink-0">+{more}</span>}
        <ChevronDown data-experience-chevron className="h-4 w-4 shrink-0" aria-hidden />
      </button>

      <Drawer open={open} onOpenChange={setOpen}>
        <DrawerContent column glass hideHandle={false} className="px-4 pt-1 pb-8">
          <DrawerHeader className="px-1">
            <DrawerTitle className="text-left text-white">{t('experience.title', { defaultValue: 'Experience' })}</DrawerTitle>
          </DrawerHeader>
          <ul className="flex flex-col">
            {list.map((entry, index) => {
              const path = experienceAccountPath(entry);
              const body = (
                <>
                  <ExperienceLogo logo={entry.logo} company={entry.company} className="h-11 w-11 rounded-[10px]" />
                  <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                    <span className="truncate text-[15px] font-semibold text-white">{entry.title}</span>
                    <span className="truncate text-sm text-zinc-300">
                      {entry.company}
                      {entry.accountUsername ? <span className="text-zinc-400"> · @{entry.accountUsername}</span> : null}
                    </span>
                    <span className="truncate text-[13px] text-zinc-400">{experienceDates(entry, t, locale)}</span>
                  </span>
                </>
              );
              return (
                <li key={`${entry.company}-${entry.start}-${index}`} className={cn(index > 0 && 'border-t border-white/10')}>
                  {path ? (
                    <button
                      type="button"
                      onClick={() => {
                        setOpen(false);
                        navigate(path);
                      }}
                      className="flex w-full items-center gap-3 rounded-[10px] py-3 text-left transition-colors [@media(hover:hover)]:hover:bg-white/[0.04]"
                      aria-label={t('experience.openCompany', { defaultValue: 'Open {{company}} on Riftn', company: entry.company })}
                    >
                      {body}
                      <ChevronRight className="h-4 w-4 shrink-0 text-zinc-500" aria-hidden />
                    </button>
                  ) : (
                    <div className="flex items-center gap-3 py-3">{body}</div>
                  )}
                </li>
              );
            })}
          </ul>
        </DrawerContent>
      </Drawer>
    </>
  );
}
