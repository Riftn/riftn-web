import { useCallback, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { cn } from '@/lib/utils';

export interface StageConfirmRequest {
  title: string;
  text?: string;
  /** The word on the button that goes through with it. */
  confirmLabel: string;
  /** The word on the button that backs out. "Cancel" unless that would be confusing. */
  cancelLabel?: string;
  run: () => void;
}

/**
 * The question asked before a stage action that cannot be taken back: ending
 * a room for everyone, cancelling an announced stage, deleting a recording,
 * giving up a speaker seat.
 *
 * These used the browser's own confirm box, which ignores the theme, cannot
 * be translated past its two buttons and, on phones, names the website
 * instead of the thing being ended.
 *
 * `room` is for the live room and anything drawn over it, which is dark on
 * every theme; `page` follows the page it opens on.
 */
export function useStageConfirm(tone: 'room' | 'page' = 'page'): {
  ask: (request: StageConfirmRequest) => void;
  dialog: ReactNode;
} {
  const { t } = useTranslation();
  // The request outlives `open` so the words stay put while the dialog leaves.
  const [request, setRequest] = useState<StageConfirmRequest | null>(null);
  const [open, setOpen] = useState(false);

  const ask = useCallback((next: StageConfirmRequest) => {
    setRequest(next);
    setOpen(true);
  }, []);

  const room = tone === 'room';
  const dialog = (
    <AlertDialog open={open} onOpenChange={setOpen}>
      <AlertDialogContent
        className={cn(
          'w-[calc(100%-2rem)] max-w-sm',
          room && 'z-[10000] border-white/10 bg-zinc-950/95 backdrop-blur-xl',
        )}
        overlayClassName={room ? 'z-[10000]' : undefined}
      >
        <AlertDialogHeader>
          <AlertDialogTitle className={cn(room && 'text-white')}>{request?.title}</AlertDialogTitle>
          {request?.text ? (
            <AlertDialogDescription className={cn(room && 'text-zinc-400')}>{request.text}</AlertDialogDescription>
          ) : (
            // Radix asks for a description; the title already says it all.
            <AlertDialogDescription className="sr-only">{request?.title}</AlertDialogDescription>
          )}
        </AlertDialogHeader>
        <AlertDialogFooter className="gap-2 sm:gap-0">
          <AlertDialogCancel>{request?.cancelLabel ?? t('common.cancel')}</AlertDialogCancel>
          <AlertDialogAction
            data-keep-white
            onClick={() => { request?.run(); }}
            className="bg-none bg-red-600 text-white active:bg-red-700 [@media(hover:hover)]:hover:bg-red-500"
          >
            {request?.confirmLabel}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );

  return { ask, dialog };
}
