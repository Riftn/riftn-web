/**
 * The gate in front of burning an NFT. A burn can't be undone, so it asks
 * once, says where the NFT goes and what that means, and only lets the red
 * button work after the person ticks that they understand.
 */
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Loader2 } from 'lucide-react';
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Checkbox } from '@/components/ui/checkbox';
import { BURN_ADDRESS } from '@/lib/market/burn';

export function BurnNftDialog({ open, onOpenChange, name, chain, copies, riftnPost, busy, onConfirm }: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  name: string;
  chain: string;
  /** ERC-1155 copies held; every one of them is burned. */
  copies: bigint | null;
  /** A Riftn post: holding it is holding fractions of that post. */
  riftnPost: boolean;
  busy: boolean;
  onConfirm: () => void;
}) {
  const { t } = useTranslation();
  const [sure, setSure] = useState(false);
  useEffect(() => { if (!open) setSure(false); }, [open]);
  const many = copies !== null && copies > 1n;

  return (
    <AlertDialog open={open} onOpenChange={(o) => { if (!busy) onOpenChange(o); }}>
      <AlertDialogContent data-burn-nft className="z-[10000] border-white/10 bg-zinc-950/95 backdrop-blur-xl">
        <AlertDialogHeader>
          <AlertDialogTitle className="text-white">{t('nftMarket.burnTitle', { defaultValue: 'Burn {{name}}?', name })}</AlertDialogTitle>
          <AlertDialogDescription className="space-y-2 text-zinc-400">
            <span className="block">
              {many
                ? t('nftMarket.burnBodyMany', { defaultValue: 'All {{n}} copies you hold on {{chain}} go to the burn address, where nobody can ever move them again.', n: copies!.toString(), chain })
                : t('nftMarket.burnBody', { defaultValue: 'It goes to the burn address on {{chain}}, where nobody can ever move it again.', chain })}
            </span>
            {riftnPost ? (
              <span className="block">{t('nftMarket.burnRiftnPost', { defaultValue: 'These are fractions of a Riftn post. Burned fractions stop earning and can’t be sold.' })}</span>
            ) : null}
            <span className="block break-all font-mono text-[11px] text-zinc-500">{BURN_ADDRESS}</span>
          </AlertDialogDescription>
        </AlertDialogHeader>
        <label className="flex min-h-11 cursor-pointer items-center gap-3 text-[14px] text-zinc-200">
          <Checkbox checked={sure} onCheckedChange={(v) => setSure(v === true)} disabled={busy} aria-label={t('nftMarket.burnSure', { defaultValue: 'I understand this can’t be undone' })} />
          <span>{t('nftMarket.burnSure', { defaultValue: 'I understand this can’t be undone' })}</span>
        </label>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={busy}>{t('common.cancel', { defaultValue: 'Cancel' })}</AlertDialogCancel>
          <button
            type="button"
            data-burn-confirm
            disabled={!sure || busy}
            onClick={onConfirm}
            className="inline-flex h-10 items-center justify-center gap-2 rounded-md bg-red-600 px-4 text-sm font-semibold text-white transition-colors hover:bg-red-500 disabled:opacity-40"
          >
            {busy ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : null}
            {t('nftMarket.burn', { defaultValue: 'Burn' })}
          </button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
