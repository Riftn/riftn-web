/**
 * Delete all 1,000 fractions of a post you already deleted. Asks for a tick
 * first, because nobody can bring them back.
 */
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import Trash2 from '@/components/ui/cut-icons/delete';
import { Button } from '@/components/ui/button';
import { DeleteTick } from './DeleteTick';
import { Drawer, DrawerContent, DrawerDescription, DrawerHeader, DrawerTitle } from '@/components/ui/drawer';
import { invalidateFractionQueries } from '@/hooks/use-fraction-marketplace';
import type { PortfolioPosition } from '@/hooks/use-fraction-portfolio';
import { deleteFractions } from '@/lib/delete-fractions';
import { deleteFractionsMessage } from './delete-fractions-message';

export function DeleteFractionsDrawer({ wallet, position, onClose }: {
  wallet: string;
  position: PortfolioPosition | null;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const [sure, setSure] = useState(false);
  const [busy, setBusy] = useState(false);
  // Keeps its words while the drawer slides away.
  const [shown, setShown] = useState(position);
  useEffect(() => {
    if (!position) return;
    setShown(position);
    setSure(false);
  }, [position]);
  const name = shown?.title?.trim() || t('fractions.postNumber', { id: shown?.tokenId ?? '' });

  const confirm = async () => {
    if (!position || !sure || busy) return;
    setBusy(true);
    try {
      await deleteFractions(wallet, position);
      queryClient.setQueriesData<PortfolioPosition[]>({ queryKey: ['fraction-portfolio', wallet.toLowerCase()] }, (old) =>
        old?.filter((p) => p.tokenId !== position.tokenId || p.chainId !== position.chainId));
      invalidateFractionQueries(queryClient, position.tokenId);
      toast.success(t('fractions.delDone', { defaultValue: 'Fractions deleted' }));
      onClose();
    } catch (err) {
      const message = deleteFractionsMessage(err, t);
      if (message) toast.error(message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Drawer open={!!position} dismissible={!busy} onOpenChange={(open) => { if (!open && !busy) onClose(); }}>
      <DrawerContent column glass data-delete-fractions>
        <DrawerHeader className="text-left">
          <DrawerTitle className="flex items-center gap-2 text-white">
            <Trash2 className="h-5 w-5 text-red-500" />{t('fractions.delFractions', { defaultValue: 'Delete fractions' })}
          </DrawerTitle>
          <DrawerDescription className="text-zinc-400">
            {t('fractions.delBody', { name, defaultValue: 'All 1,000 fractions of “{{name}}” are destroyed. Nobody can bring them back, hold them or sell them.' })}
          </DrawerDescription>
        </DrawerHeader>
        <div className="space-y-3 px-4 pb-6">
          <label className="flex min-h-11 cursor-pointer items-center gap-3 text-[14px] text-white">
            <DeleteTick checked={sure} disabled={busy} onCheckedChange={(v) => setSure(v === true)} />
            <span>{t('fractions.delSure', { defaultValue: 'I understand this can’t be undone' })}</span>
          </label>
          <div className="flex gap-3">
            <Button variant="ghost" disabled={busy} onClick={onClose} className="flex-1 text-zinc-400 hover:bg-white/10 hover:text-white">
              {t('common.cancel', { defaultValue: 'Cancel' })}
            </Button>
            <Button
              variant="destructive"
              data-keep-white
              data-delete-fractions-confirm
              loading={busy}
              disabled={!sure || busy}
              onClick={() => void confirm()}
              className="flex-1 bg-red-600 bg-none text-white active:scale-[0.97] active:bg-red-800 [@media(hover:hover)]:hover:brightness-90"
            >
              {t('fractions.delFractions', { defaultValue: 'Delete fractions' })}
            </Button>
          </div>
        </div>
      </DrawerContent>
    </Drawer>
  );
}
