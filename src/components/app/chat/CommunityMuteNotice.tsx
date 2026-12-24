import { ThumbsDown } from 'lucide-react';
import { cn } from '@/lib/utils';
import { communityMuteText } from '@/lib/chat-refusal';

/**
 * Takes the composer's place in Public Chat while the community has someone
 * muted: one of their lines got enough downvotes to be hidden.
 */
export function CommunityMuteNotice({ mute, className }: { mute: { until: number }; className?: string }) {
  return (
    <div
      role="status"
      data-community-mute
      className={cn('flex items-start gap-2 rounded-xl border border-white/[0.08] bg-white/[0.04] px-3 py-2.5 text-sm text-zinc-300', className)}
    >
      <ThumbsDown className="mt-0.5 h-4 w-4 flex-shrink-0 text-zinc-400" aria-hidden />
      <p className="min-w-0 leading-snug">{communityMuteText(mute)}</p>
    </div>
  );
}

/** The mute still has time left. */
export const isCommunityMuted = (mute: { until: number } | null | undefined): mute is { until: number } =>
  !!mute && mute.until > Date.now();
