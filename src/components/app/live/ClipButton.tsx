/**
 * Clip: the viewer's button on a live stream and its replay.
 *
 * Live, it asks the function to grab the last minute the viewer saw; on a replay
 * it opens the editor around where they are watching (`getMoment`). Signed-out
 * viewers are sent to log in first — a clip is posted from their account.
 */
import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import Scissors from '@/components/ui/cut-icons/trim';
import { cn } from '@/lib/utils';
import { useAuth } from '@/contexts/AuthContext';
import { captureLiveClip, type ClipMoment, type LiveClip } from '@/lib/api/live-clips';
import { ClipEditorSheet } from './ClipEditorSheet';
import { errorLine } from '@/lib/error-line';

interface Props {
  tokenId: string | number;
  /** Where the viewer is in the replay, or how far behind a live they have rewound. */
  getMoment?: () => ClipMoment;
  className?: string;
  iconClassName?: string;
  /** Write "Clip" next to the icon. */
  withLabel?: boolean;
}

/**
 * The clip flow without its own button, for the live three-dot menu: `start`
 * runs from the menu row and `sheet` is rendered outside the menu, which
 * unmounts on select.
 */
export function useLiveClip(tokenId: string | number, getMoment?: () => ClipMoment) {
  const { t } = useTranslation();
  const { isAuthenticated, openLoginModal } = useAuth();
  const [open, setOpen] = useState(false);
  const [clip, setClip] = useState<LiveClip | null>(null);
  // A ref: a second tap can land before a state change has rendered.
  const busy = useRef(false);
  const [startError, setStartError] = useState<string | null>(null);

  const start = async () => {
    if (!isAuthenticated) {
      openLoginModal();
      return;
    }
    // Closed and tapped again while the first grab is starting: show that one.
    if (busy.current) {
      setOpen(true);
      return;
    }
    busy.current = true;
    setClip(null);
    setStartError(null);
    setOpen(true);
    try {
      setClip(await captureLiveClip(tokenId, getMoment?.()));
    } catch (e) {
      // The sheet stays open on the reason, with Retry, instead of spinning.
      setStartError(errorLine(e, t('liveClips.failed', 'This clip could not be made.')));
    } finally {
      busy.current = false;
    }
  };

  return {
    start,
    sheet: <ClipEditorSheet clip={clip} open={open} onOpenChange={setOpen} startError={startError} onRetry={start} />,
  };
}

export function ClipButton({ tokenId, getMoment, className, iconClassName, withLabel }: Props) {
  const { t } = useTranslation();
  const { start, sheet } = useLiveClip(tokenId, getMoment);

  return (
    <>
      <button
        type="button"
        onClick={start}
        aria-label={t('liveClips.button', 'Clip this moment')}
        title={t('liveClips.button', 'Clip this moment')}
        className={cn('inline-flex items-center justify-center', className)}
      >
        <Scissors className={cn('h-5 w-5', iconClassName)} />
        {withLabel && <span>{t('liveClips.title', 'Clip')}</span>}
      </button>
      {sheet}
    </>
  );
}
