/**
 * The phone live viewer once its chrome is cleared: nothing but the picture,
 * and a small rotate button in the top corner. A tap on the picture, or Show
 * controls in the hold drawer, brings the controls back. The app's LiveStreamPlayer draws the same thing.
 *
 * Rotate used to sit bottom-right, where the like button is: tapping likes
 * fast, one tap that missed cleared the screen and the next turned the live
 * sideways. Taps in the first moment after this layer appears are ignored too.
 */
import { useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { RotateCw } from 'lucide-react';
import MessageSquare from '@/components/ui/cut-icons/messages';
import { cn } from '@/lib/utils';
import { MediaControlIcon } from '@/components/app/video/MediaControlIcon';

interface Props {
  onRestore: () => void;
  onPictureClick?: React.MouseEventHandler<HTMLDivElement>;
  onRotate: () => void;
  onTouchStart?: (e: React.TouchEvent) => void;
  onTouchEnd?: (e: React.TouchEvent) => void;
  onTouchCancel?: (e: React.TouchEvent) => void;
  swipeRooms?: boolean;
  /** Press-and-hold handlers: the picture's options drawer. */
  holdBind?: React.HTMLAttributes<HTMLDivElement>;
  /** Desktop overlay only: shows the room over the cleared picture. */
  onToggleChat?: () => void;
  chatOpen?: boolean;
}

/** A tap this soon after the layer appears was aimed at the button that was there. */
export const CLEARED_ARM_MS = 700;

export function LiveClearedLayer({ onRestore, onPictureClick, onRotate, onTouchStart, onTouchEnd, onTouchCancel, swipeRooms, holdBind, onToggleChat, chatOpen = false }: Props) {
  const { t } = useTranslation();
  const shownAt = useRef(Date.now());
  const armed = () => Date.now() - shownAt.current >= CLEARED_ARM_MS;
  return (
    <>
      <div
        data-no-navigate
        data-live-restore
        {...holdBind}
        role="button"
        tabIndex={0}
        aria-label={t('liveAudience.showControls', 'Show controls')}
        className={cn('absolute inset-0 z-40', swipeRooms && 'touch-pan-x')}
        onTouchStart={onTouchStart}
        onTouchEnd={onTouchEnd}
        onTouchCancel={onTouchCancel}
        onClick={onPictureClick ?? ((e) => { e.stopPropagation(); onRestore(); })}
        onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ' || e.key === 'Escape') onRestore(); }}
      />
      {onToggleChat && (
        <button
          type="button"
          data-no-navigate
          data-live-cleared-chat-toggle
          aria-pressed={chatOpen}
          aria-label={chatOpen ? t('stages.hideChat', 'Hide chat') : t('stages.showChat', 'Show chat')}
          onClick={(e) => { e.stopPropagation(); if (armed()) onToggleChat(); }}
          data-media-icon
          data-on-media
          className="absolute bottom-[max(1rem,env(safe-area-inset-bottom))] right-4 z-50 flex h-10 w-10 items-center justify-center text-white"
        >
          <MediaControlIcon icon={MessageSquare} size={20} active={chatOpen} />
        </button>
      )}
      <button
        type="button"
        data-no-navigate
        data-live-rotate
        aria-label={t('liveAudience.rotate', 'Rotate screen')}
        onClick={(e) => { e.stopPropagation(); if (armed()) onRotate(); }}
        data-media-icon
        data-on-media
        className="absolute top-[calc(max(1rem,env(safe-area-inset-top))+0.5rem)] right-4 z-50 flex h-10 w-10 items-center justify-center text-white"
      >
        <MediaControlIcon icon={RotateCw} size={20} />
      </button>
    </>
  );
}
