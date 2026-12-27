import { CAMPAIGN_STATUS_LABELS, type AdCampaign } from '@/lib/ads/povr';
import { cn } from '@/lib/utils';

const STATUS_STYLES: Record<string, string> = {
  active: 'bg-emerald-500/15 text-emerald-500',
  pending_review: 'bg-yellow-500/15 text-yellow-500',
  paused: 'bg-zinc-500/15 text-muted-foreground',
  draft: 'bg-foreground/10 text-muted-foreground',
  rejected: 'bg-red-500/15 text-red-500',
  completed: 'bg-foreground/10 text-foreground',
  archived: 'bg-foreground/5 text-muted-foreground',
};

export function StatusPill({ status }: { status: AdCampaign['status'] }) {
  return (
    <span className={cn('px-2 py-0.5 rounded-lg text-[11px] font-medium', STATUS_STYLES[status] || STATUS_STYLES.draft)}>
      {CAMPAIGN_STATUS_LABELS[status] ?? status}
    </span>
  );
}
