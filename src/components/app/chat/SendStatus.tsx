import { Check, CheckCheck, CircleAlert, X } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import '@/styles/send-status.css';

export type SendState = 'sending' | 'failed' | undefined;

/**
 * The little mark beside a message you just sent.
 *
 * While the send is in flight a ring spins in a fixed 12px box; when it lands
 * the ring stops and the box stays where it is, so the line never shifts. A
 * send that failed keeps its line and offers Retry in place.
 */
export function SendStatus({
  state,
  onRetry,
  onDiscard,
  className = '',
}: {
  state: SendState;
  onRetry?: () => void;
  onDiscard?: () => void;
  className?: string;
}) {
  const { t } = useTranslation();
  if (state === 'failed') {
    return (
      <span className={`dh-send-failed ${className}`} role="alert">
        <span className="inline-flex items-center gap-1 text-red-400">
          <CircleAlert aria-hidden className="h-3.5 w-3.5 shrink-0" />
          {t('messages.notSent', { defaultValue: 'Not sent' })}
        </span>
        {onRetry && (
          <button type="button" onClick={onRetry} className="font-semibold text-white">
            {t('messages.retrySend', { defaultValue: 'Retry' })}
          </button>
        )}
        {onDiscard && (
          <button
            type="button"
            onClick={onDiscard}
            aria-label={t('messages.discardSend', { defaultValue: 'Remove' })}
            className="text-zinc-400"
          >
            <X aria-hidden className="h-4 w-4" />
          </button>
        )}
      </span>
    );
  }
  return (
    <span
      className={`dh-send-status ${className}`}
      data-state={state === 'sending' ? 'sending' : 'sent'}
      role={state === 'sending' ? 'status' : undefined}
      aria-label={state === 'sending' ? t('messages.sending', { defaultValue: 'Sending' }) : undefined}
    />
  );
}

/** One tick when it is delivered, two when it is read. The same box for both, so the line never shifts. */
export function SentMark({ read }: { read?: boolean }) {
  const Mark = read ? CheckCheck : Check;
  return <Mark aria-hidden className="h-3.5 w-3.5 shrink-0" strokeWidth={2.25} />;
}
