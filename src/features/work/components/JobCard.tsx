import { StatusWord } from '@/components/app/StatusWord';
import { tokenLabel } from '@/lib/token-label';
import { walledRow } from '@/components/ErrorBoundary';
import { useRef, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';

import { ThemedIcon, type ThemeIconKey } from '@/components/app/war/WarHudIcon';
import type { WorkJob, WorkJobType } from '../types';
import { bountyPath } from '../seo';
import { jobUsd } from '../job-usd';
import { useTranslation as useAutoTranslate } from '@/components/app/TranslatableText';
import { BountyShareButton } from './BountyShareButton';

const TYPE_LABEL_KEY: Record<string, string> = {
  shill: 'work.typeShillShort',
  clipping: 'work.typeClipping',
  contract: 'work.typeContract',
};

const TYPE_ICON: Record<WorkJobType, ThemeIconKey> = {
  shill: 'messages',
  clipping: 'videos',
  contract: 'command',
};

/** The rows share one pane: a line under each, and one between the two columns on wide screens. */
const ROW = 'relative border-b border-white/10 px-4 py-4 sm:odd:border-r';

/** The list itself. The pane hides the last row's line. */
export function JobRows({ children }: { children: ReactNode }) {
  return <div className="overflow-hidden rounded-[inherit]"><div data-two-columns className="-mb-px grid sm:grid-cols-2">{children}</div></div>;
}

/** A bounty's own words, in the reader's language. */
function JobText({ text, as: Tag, className }: { text: string; as: 'h3' | 'p'; className: string }) {
  const ref = useRef<HTMLHeadingElement & HTMLParagraphElement>(null);
  const { isTranslated, translatedText } = useAutoTranslate(text, true, ref, true);
  return <Tag ref={ref} className={className}>{isTranslated ? translatedText : text}</Tag>;
}

export const JobCard = walledRow(function JobCard({ job }: { job: WorkJob }) {
  const { t } = useTranslation();
  const isBoosted = job.boost_expires_at && new Date(job.boost_expires_at) > new Date();
  const deadline = job.deadline ? new Date(job.deadline).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' }) : '';
  const ended = !!job.deadline && Date.parse(job.deadline) <= Date.now();
  const usd = jobUsd(job.total_budget, job.currency);
  return (
    <div className={`${ROW} transition-colors [@media(hover:hover)]:hover:bg-white/[0.04]`}>
    {/* One link per row: its ::after covers the whole row, Share sits above it. */}
    <Link to={bountyPath(job)} className="block after:absolute after:inset-0">
      <div className="flex items-start justify-between gap-3 mb-3">
        <div className="flex items-center gap-2 text-xs">
          <span className="inline-flex items-center gap-1 text-white/70">
            <ThemedIcon icon={TYPE_ICON[job.job_type] ?? 'bounties'} alt="" className="w-4 h-4 object-contain" /> {t(TYPE_LABEL_KEY[job.job_type] ?? 'work.typeContract')}
          </span>
          {job.platform && (
            <span className="text-white/60">{job.platform}</span>
          )}
          {isBoosted && <StatusWord className="text-white">{t('work.boosted')}</StatusWord>}
        </div>
        <div className="text-right">
          <div className="text-lg font-semibold text-white tabular-nums">
            {job.total_budget.toLocaleString(undefined, { maximumFractionDigits: 2 })} {tokenLabel(job.currency)}
          </div>
          {usd && <div className="text-xs text-white/60 tabular-nums">{usd}</div>}
          {job.job_type !== 'contract' && (
            <div className="text-[11px] text-white/50">
              {job.price_per_unit} {tokenLabel(job.currency)}/{job.job_type === 'clipping' ? t('work.unitViews') : t('work.unitTask')}
            </div>
          )}
        </div>
      </div>

      <JobText as="h3" text={job.title} className="text-base font-semibold text-white line-clamp-1 mb-1" />
      <JobText as="p" text={job.description ?? ''} className="text-sm text-white/60 line-clamp-2" />
    </Link>
      <div className="mt-2 flex items-center gap-2">
        <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-4 gap-y-1 text-xs text-white/50">
          {job.application_count > 0 && <span>{t('work.appsCount', { count: job.application_count })}</span>}
          {job.submission_count > 0 && <span>{t('work.subsCount', { count: job.submission_count })}</span>}
          {job.max_units > 1 && <span>{t('work.unitsDone', { done: job.units_approved, max: job.max_units })}</span>}
          {job.deadline && <span>{ended ? deadline : t('work.endsOn', { date: deadline })}</span>}
        </div>
        <div className="relative z-10"><BountyShareButton job={job} iconOnly /></div>
      </div>
    </div>
  );
}, (props) => props.job, 'JobCard');

/** A bounty that is still on its way, in the row's own shape. */
export function JobCardSkeleton() {
  return (
    <div aria-hidden="true" className={ROW}>
      <div className="mb-3 flex h-[46px] items-start justify-between gap-3">
        <div className="theme-skeleton h-4 w-24 rounded" />
        <div className="theme-skeleton h-6 w-20 rounded" />
      </div>
      <div className="theme-skeleton mb-2 h-5 w-3/5 rounded" />
      <div className="theme-skeleton mb-2 h-3 w-full rounded" />
      <div className="theme-skeleton h-3 w-2/3 rounded" />
      <div className="mt-3 flex h-9 items-center justify-between">
        <div className="theme-skeleton h-3 w-28 rounded" />
        <div className="theme-skeleton h-7 w-7 rounded-lg" />
      </div>
    </div>
  );
}
