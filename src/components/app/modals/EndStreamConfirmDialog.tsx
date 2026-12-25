/**
 * End Stream confirmation
 * =======================
 * Ending a broadcast is one-way — the ingest drops, the live card dies and a
 * browser broadcast that never aired has its post discarded. Every End Stream
 * control used to fire on a single tap, including a red pill sitting a few
 * pixels from the controls on a phone. This is the gate they all share.
 */

import { useTranslation } from 'react-i18next';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';

export function EndStreamConfirmDialog({
  open,
  onOpenChange,
  onConfirm,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onConfirm: () => void;
}) {
  const { t } = useTranslation();
  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      {/* A solid card: it opens over a moving, often bright, picture. */}
      <AlertDialogContent className="z-[10000] border-white/10 bg-zinc-950/95 backdrop-blur-xl">
        <AlertDialogHeader>
          <AlertDialogTitle className="text-white">{t('goLive.endStreamConfirmTitle')}</AlertDialogTitle>
          <AlertDialogDescription className="text-zinc-400">
            {t('goLive.endStreamConfirmBody')}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>{t('goLive.keepStreaming')}</AlertDialogCancel>
          <AlertDialogAction
            onClick={onConfirm}
            data-golive-end-confirm
            className="bg-red-600 text-white hover:bg-red-500"
          >
            {t('goLive.endStream')}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
