import { useTranslation } from 'react-i18next';
import AddAccount from '@/components/ui/cut-icons/add-account';
import Check from '@/components/ui/cut-icons/check';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { Drawer, DrawerContent, DrawerDescription, DrawerTitle } from '@/components/ui/drawer';
import { Button } from '@/components/ui/button';
import { useIsMobile } from '@/hooks/use-mobile';
import { formatCount } from '@/lib/format-count';
import type { BulkFollowAudience } from '@/lib/api/dehub/social';

export type FollowAllOfferStage = 'loading' | 'offer' | 'confirm' | 'working' | 'done' | 'error';

const FOLLOW_ALL_AUDIENCES: BulkFollowAudience[] = ['active', 'avatar', 'badge', 'everyone'];

interface FollowAllOfferSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  stage: FollowAllOfferStage;
  /** How many each group would add; null while counting. */
  options: Record<BulkFollowAudience, number> | null;
  /** The group picked (confirm, working, done). */
  audience: BulkFollowAudience | null;
  total: number;
  done?: number;
  failed?: number;
  onPick: (audience: BulkFollowAudience) => void;
  onConfirm: () => void;
  onBack: () => void;
  onNotNow: () => void;
}

/**
 * "Follow all": four groups with how many each would add (active this month,
 * with a profile photo, badge holders, everyone), a second tap to confirm,
 * progress while the server works through them, then the result.
 * Drawer on phone widths, dialog on desktop. Same steps as the app.
 */
export function FollowAllOfferSheet({ open, onOpenChange, stage, options, audience, total, done = 0, failed = 0, onPick, onConfirm, onBack, onNotNow }: FollowAllOfferSheetProps) {
  const { t } = useTranslation();
  const isMobile = useIsMobile();
  const n = formatCount(total);

  const label = (a: BulkFollowAudience) => ({
    active: t('follow.followAll.optActive', 'Everyone active this month'),
    avatar: t('follow.followAll.optAvatar', 'Everyone with a profile photo'),
    badge: t('follow.followAll.optBadge', 'Every badge holder'),
    everyone: t('follow.followAll.optEveryone', 'Everyone active this year'),
  })[a];

  const nobody = stage === 'offer' && !!options && FOLLOW_ALL_AUDIENCES.every(a => options[a] === 0);

  const title = stage === 'done'
    ? t('follow.followAll.doneTitle', 'Done')
    : stage === 'confirm'
      ? t('follow.followAll.confirmTitle', 'Follow {{n}} people?', { n })
      : stage === 'working'
        ? (audience ? label(audience) : t('follow.followAll.title', 'Follow more people?'))
        : t('follow.followAll.title', 'Follow more people?');

  const body = stage === 'done'
    ? (failed > 0
      ? t('follow.followAll.doneSome', 'Followed {{done}}. {{failed}} could not be followed.', { done: formatCount(done), failed: formatCount(failed) })
      : t('follow.followAll.doneAll', 'You now follow {{done}} more people.', { done: formatCount(done) }))
    : stage === 'working'
      ? t('follow.followAll.working', 'Following {{done}} of {{total}}...', { done: formatCount(done), total: n })
      : stage === 'error'
        ? t('follow.followAll.failed', 'Could not start. Try again in a minute.')
        : stage === 'confirm'
          ? t('follow.followAll.confirmBody', 'Private accounts are skipped and nobody gets a notification for each follow. You can unfollow anyone later.')
          : nobody
            ? t('follow.followAll.nobody', 'You already follow everyone here.')
            : t('follow.followAll.body', 'Pick a group and follow everyone in it at once.');

  const progress = total > 0 ? Math.min(100, Math.round(((done + failed) / total) * 100)) : 0;

  const content = (
    <div data-follow-all-offer={stage} className="flex flex-col items-center gap-4 px-5 pb-6 pt-2 text-center">
      <span data-follow-all-icon className="mt-2 flex h-16 w-16 items-center justify-center rounded-2xl border border-white/15 bg-white/[0.08] text-white">
        {stage === 'done' ? <Check className="h-8 w-8" /> : <AddAccount className="h-8 w-8" />}
      </span>
      <p className="max-w-xs text-sm text-zinc-400" aria-live="polite">{body}</p>
      {stage === 'working' && (
        <div data-follow-all-progress className="h-1.5 w-full overflow-hidden rounded-full bg-white/10">
          <div className="h-full rounded-full bg-white/80 transition-[width] duration-500" style={{ width: `${progress}%` }} />
        </div>
      )}
      <div className="flex w-full flex-col gap-2">
        {(stage === 'offer' || stage === 'loading') && (
          <>
            {FOLLOW_ALL_AUDIENCES.map(a => {
              const count = options?.[a];
              return (
                <Button
                  key={a}
                  variant="secondary"
                  data-follow-all-option={a}
                  disabled={stage === 'loading' || !count}
                  className="h-12 w-full justify-between rounded-[10px] px-4 text-sm font-semibold"
                  onClick={() => onPick(a)}
                >
                  <span className="truncate">{label(a)}</span>
                  <span data-follow-all-count className="shrink-0 tabular-nums text-zinc-400">
                    {count === undefined ? '...' : formatCount(count)}
                  </span>
                </Button>
              );
            })}
            <Button variant="ghost" className="w-full rounded-[10px]" onClick={onNotNow}>
              {t('follow.followAll.notNow', 'Not now')}
            </Button>
          </>
        )}
        {stage === 'confirm' && (
          <>
            <Button size="lg" data-follow-all-confirm className="w-full rounded-[10px]" onClick={onConfirm}>
              {t('follow.followAll.confirm', 'Yes, follow {{n}}', { n })}
            </Button>
            <Button variant="ghost" className="w-full rounded-[10px]" onClick={onBack}>
              {t('follow.followAll.cancel', 'Cancel')}
            </Button>
          </>
        )}
        {stage === 'working' && (
          <Button variant="ghost" className="w-full rounded-[10px]" onClick={() => onOpenChange(false)}>
            {t('follow.followAll.background', 'Keep going in the background')}
          </Button>
        )}
        {stage === 'error' && (
          <>
            <Button size="lg" className="w-full rounded-[10px]" onClick={onConfirm}>
              {t('follow.tryAgain', 'Try again')}
            </Button>
            <Button variant="ghost" className="w-full rounded-[10px]" onClick={() => onOpenChange(false)}>
              {t('follow.followAll.close', 'Close')}
            </Button>
          </>
        )}
        {stage === 'done' && (
          <Button size="lg" className="w-full rounded-[10px]" onClick={() => onOpenChange(false)}>
            {t('follow.followAll.close', 'Close')}
          </Button>
        )}
      </div>
    </div>
  );

  if (isMobile) {
    return (
      <Drawer open={open} onOpenChange={onOpenChange}>
        <DrawerContent data-follow-all-sheet glass>
          <DrawerTitle className="px-5 pt-5 text-center text-lg font-semibold text-white">{title}</DrawerTitle>
          <DrawerDescription className="sr-only">{body}</DrawerDescription>
          {content}
        </DrawerContent>
      </Drawer>
    );
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent data-follow-all-sheet className="max-w-sm border border-white/10 bg-black/40 shadow-2xl backdrop-blur-2xl">
        <DialogTitle className="pt-2 text-center text-lg font-semibold text-white">{title}</DialogTitle>
        <DialogDescription className="sr-only">{body}</DialogDescription>
        {content}
      </DialogContent>
    </Dialog>
  );
}

export default FollowAllOfferSheet;
