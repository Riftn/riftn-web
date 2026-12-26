import { useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AlertTriangle } from 'lucide-react';
import { NoticeGate } from './NoticeGate';
import { useTranslation as useAutoTranslate } from '../TranslatableText';

/** The server's limit (dehub-stream-backend src/nft/content-warning). */
export const CONTENT_WARNING_MAX = 200;

/**
 * Whether a post opens collapsed behind its content warning, and the switch
 * that opens it. Per card and per session, like the mature gate: a warning
 * tells you what is coming, it does not lock anything.
 */
export function useContentWarning(spoilerText?: string) {
  const text = spoilerText?.trim() || '';
  const [revealed, setRevealed] = useState(false);
  const reveal = useCallback(() => setRevealed(true), []);
  return { text, hidden: !!text && !revealed, reveal };
}

/**
 * The warning in place of a post. Covers the body and the media together, the
 * way Mastodon does, so neither gives away what the warning is about. The
 * creator's own line is the message on the cover; the stock notice is only for
 * a warning that came without one.
 */
export function ContentWarningGate({ text, preview, onReveal, className }: { text?: string; preview?: string; onReveal: () => void; className?: string }) {
  const { t } = useTranslation();
  const own = text?.trim() || '';
  // The creator's line translates itself like the post does, so a reader sees
  // the warning in their own language before choosing to open it.
  const { isTranslated, translatedText } = useAutoTranslate(own, true, undefined, true);
  const shown = (isTranslated && translatedText) || own;
  return (
    <NoticeGate
      preview={preview}
      icon={<AlertTriangle className="h-6 w-6" aria-hidden="true" />}
      label={t('contentWarning.label')}
      description={shown || t('contentWarning.notice', { defaultValue: 'The creator added a warning' })}
      action={t('contentWarning.view', { defaultValue: 'View post' })}
      onReveal={onReveal}
      className={className}
    />
  );
}
