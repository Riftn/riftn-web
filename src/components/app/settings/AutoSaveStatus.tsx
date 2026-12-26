import { Check, Loader2 } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { cn } from '@/lib/utils';
import type { AutoSaveStatus as Status } from '@/hooks/use-auto-save';

/**
 * The quiet line that replaces a Save button: "Saving…", then "Saved", or
 * "Not saved · Retry". Keeps one fixed footprint so nothing beside it moves.
 */
export function AutoSaveStatus({
  status,
  onRetry,
  className,
}: {
  status: Status;
  onRetry?: () => void;
  className?: string;
}) {
  const { t } = useTranslation();
  return (
    <div
      data-auto-save={status}
      aria-live="polite"
      className={cn('flex h-9 min-w-[96px] items-center justify-end gap-1.5 text-[13px] font-medium', className)}
    >
      {status === 'saving' && (
        <>
          <Loader2 className="size-3.5 shrink-0 animate-spin text-zinc-400" />
          <span className="text-zinc-400">{t('autoSave.saving', { defaultValue: 'Saving…' })}</span>
        </>
      )}
      {status === 'saved' && (
        <>
          <Check className="size-3.5 shrink-0 text-zinc-400" />
          <span className="text-zinc-400">{t('autoSave.saved', { defaultValue: 'Saved' })}</span>
        </>
      )}
      {status === 'error' && (
        <button
          type="button"
          onClick={onRetry}
          className="flex h-9 items-center gap-1 rounded-[8px] px-1 text-red-400 [@media(hover:hover)]:hover:text-red-300"
        >
          {t('autoSave.failed', { defaultValue: 'Not saved' })}
          <span aria-hidden>·</span>
          <span className="underline underline-offset-2">{t('autoSave.retry', { defaultValue: 'Retry' })}</span>
        </button>
      )}
    </div>
  );
}
