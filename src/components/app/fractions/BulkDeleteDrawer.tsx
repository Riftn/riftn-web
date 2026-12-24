/**
 * Delete the fractions you hold of several posts in one go. One post at a time,
 * so when one fails the rest stay selected and nothing is counted as gone.
 */
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import Trash2 from '@/components/ui/cut-icons/delete';
import { Button } from '@/components/ui/button';
import { Drawer, DrawerContent, DrawerDescription, DrawerHeader, DrawerTitle } from '@/components/ui/drawer';
import { invalidateFractionQueries } from '@/hooks/use-fraction-marketplace';
import type { PortfolioPosition } from '@/hooks/use-fraction-portfolio';
import { deleteFractions } from '@/lib/delete-fractions';
import { formatCount } from '@/lib/format-count';
import { cardKey } from '@/lib/hidden-cards';
import { DeleteTick } from './DeleteTick';
import { FractionThumb } from './FractionThumb';
import { deleteFractionsMessage } from './delete-fractions-message';

export function BulkDeleteDrawer({ wallet, open, onOpenChange, positions, onDone }: {
  wallet: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  positions: PortfolioPosition[];
  onDone: () => void;
}) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const [sure, setSure] = useState(false);
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const busy = !!progress;
  useEffect(() => { if (open) setSure(false); }, [open]);

  const confirm = async () => {
    if (!sure || busy || !positions.length) return;
    // Deleted posts leave `positions` as they go, so walk a copy.
    const posts = [...positions];
    let done = 0;
    setProgress({ done, total: posts.length });
    try {
      for (const post of posts) {
        await deleteFractions(wallet, post, true);
        done++;
        setProgress({ done, total: posts.length });
        queryClient.setQueriesData<PortfolioPosition[]>({ queryKey: ['fraction-portfolio', wallet.toLowerCase()] }, (old) =>
          old?.filter((p) => cardKey(p) !== cardKey(post)));
        invalidateFractionQueries(queryClient, post.tokenId);
      }
      toast.success(t('fractions.delDone', { defaultValue: 'Fractions deleted' }));
      onDone();
    } catch (err) {
      if (done) toast.message(t('fractions.delPartial', { done, total: posts.length, defaultValue: 'Deleted {{done}} of {{total}}. The rest are still selected.' }));
      const message = deleteFractionsMessage(err, t);
      if (message) toast.error(message);
    } finally {
      setProgress(null);
    }
  };

  return (
    <Drawer open={open} dismissible={!busy} onOpenChange={(next) => { if (!busy) onOpenChange(next); }}>
      <DrawerContent column glass data-bulk-delete>
        <DrawerHeader className="text-left">
          <DrawerTitle className="flex items-center gap-2 text-white">
            <Trash2 className="h-5 w-5 text-red-500" />{t('fractions.delFractions', { defaultValue: 'Delete fractions' })}
          </DrawerTitle>
          <DrawerDescription className="text-zinc-400">
            {t('fractions.delManyBody', { n: formatCount(positions.length), defaultValue: 'Every fraction you hold of the selected posts ({{n}}) is destroyed. They stop earning, and nobody can bring them back.' })}
          </DrawerDescription>
        </DrawerHeader>
        <div className="flex min-h-0 flex-col gap-3 px-4 pb-6">
          <ul className="max-h-[36dvh] divide-y divide-white/10 overflow-y-auto rounded-xl border border-white/10 px-3 scrollbar-hide">
            {positions.map((p) => (
              <li key={cardKey(p)} className="flex min-h-14 items-center gap-3">
                <div className="h-10 w-10 shrink-0 overflow-hidden rounded-lg bg-white/5">
                  <FractionThumb tokenId={p.tokenId} imageUrl={p.imageUrl} title={p.title} postType={p.postType} width={80} />
                </div>
                <span className="min-w-0 flex-1 truncate text-[14px] text-white">{p.title?.trim() || t('fractions.postNumber', { id: p.tokenId })}</span>
                <span className="text-[13px] tabular-nums text-zinc-400">{formatCount(p.balance)}</span>
              </li>
            ))}
          </ul>
          <label className="flex min-h-11 cursor-pointer items-center gap-3 text-[14px] text-white">
            <DeleteTick checked={sure} disabled={busy} onCheckedChange={(v) => setSure(v === true)} />
            <span>{t('fractions.delSure', { defaultValue: 'I understand this can’t be undone' })}</span>
          </label>
          <div className="flex gap-3">
            <Button variant="ghost" disabled={busy} onClick={() => onOpenChange(false)} className="flex-1 text-zinc-400 hover:bg-white/10 hover:text-white">
              {t('common.cancel', { defaultValue: 'Cancel' })}
            </Button>
            <Button
              variant="destructive"
              data-keep-white
              data-bulk-delete-confirm
              loading={busy}
              disabled={!sure || busy || !positions.length}
              onClick={() => void confirm()}
              className="flex-1 bg-red-600 bg-none text-white active:scale-[0.97] active:bg-red-800 [@media(hover:hover)]:hover:brightness-90"
            >
              {progress
                ? t('fractions.delProgress', { done: progress.done, total: progress.total, defaultValue: 'Deleting {{done}} of {{total}}' })
                : t('fractions.delFractions', { defaultValue: 'Delete fractions' })}
            </Button>
          </div>
        </div>
      </DrawerContent>
    </Drawer>
  );
}
