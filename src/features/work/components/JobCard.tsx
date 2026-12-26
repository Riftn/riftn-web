import { tokenLabel } from '@/lib/token-label';
import { walledRow } from '@/components/ErrorBoundary';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';

import { ThemedIcon, type ThemeIconKey } from '@/components/app/war/WarHudIcon';
import type { WorkJob, WorkJobType } from '../types';
import { bountyPath } from '../seo';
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

export const JobCard = walledRow(function JobCard({ job }: { job: WorkJob }) {
  const { t } = useTranslation();
  const isBoosted = job.boost_expires_at && new Date(job.boost_expires_at) > new Date();
  const deadline = job.deadline ? new Date(job.deadline).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' }) : '';
  const ended = !!job.deadline && Date.parse(job.deadline) <= Date.now();
  return (
    <div data-kit-section data-kit-tile className="relative bg-black/60 backdrop-blur-[24px] border border-white/10 rounded-2xl p-5 hover:border-white/20 transition-colors">
    {/* One link per card: its ::after covers the whole tile, Share sits above it. */}
    <Link to={bountyPath(job)} className="block after:absolute after:inset-0">
      <div className="flex items-start justify-between gap-3 mb-3">
        <div className="flex items-center gap-2 text-xs">
          <span className="inline-flex items-center gap-1 text-white/70">
            <ThemedIcon icon={TYPE_ICON[job.job_type] ?? 'bounties'} alt="" className="w-4 h-4 object-contain" /> {t(TYPE_LABEL_KEY[job.job_type] ?? 'work.typeContract')}
          </span>
          {job.platform && (
            <span className="text-white/60">{job.platform}</span>
          )}
          {isBoosted && <span className="px-2 py-0.5 rounded-md bg-amber-400/20 text-amber-200">{t('work.boosted')}</span>}
        </div>
        <div className="text-right">
          <div className="text-lg font-semibold text-white tabular-nums">
            {job.total_budget.toLocaleString(undefined, { maximumFractionDigits: 2 })} {tokenLabel(job.currency)}
          </div>
          {job.job_type !== 'contract' && (
            <div className="text-[11px] text-white/50">
              {job.price_per_unit} {tokenLabel(job.currency)}/{job.job_type === 'clipping' ? t('work.unitViews') : t('work.unitTask')}
            </div>
          )}
        </div>
      </div>

      <h3 className="text-base font-semibold text-white line-clamp-1 mb-1">{job.title}</h3>
      <p className="text-sm text-white/60 line-clamp-2">{job.description}</p>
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

/** A bounty that is still on its way, in the card's own shape. */
export function JobCardSkeleton() {
  return (
    <div data-kit-section data-kit-tile aria-hidden="true" className="bg-black/60 backdrop-blur-[24px] border border-white/10 rounded-2xl p-5">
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
