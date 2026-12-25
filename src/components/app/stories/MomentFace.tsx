import { Suspense, useContext, useRef, type MouseEvent, type ReactNode } from 'react';
import { Maximize2, Play } from 'lucide-react';
import { useMenuPoint } from '@/components/app/chat/message-menu-kit';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { AuthContext } from '@/contexts/AuthContext';
import { useMomentPeek, refreshMomentPeeks } from '@/hooks/use-moment-peek';
import { useStoriesEnabled } from '@/hooks/use-stories-enabled';
import { getUserStories, type MomentPeek } from '@/lib/api/dehub/stories';
import { lazyWithRetry } from '@/lib/lazy-with-retry';
import { cn } from '@/lib/utils';
import { useStoriesStore } from '@/store/storiesStore';
import { playable } from './story-utils';
import '@/styles/moment-face.css';

// Only a profile's picture asks. Every post header has this face too, and the
// menu brings the whole emoji panel with it, so it loads as the finger lands.
const MessageMenu = lazyWithRetry(() => import('@/components/app/chat/MessageMenu').then(({ MessageMenu }) => ({ default: MessageMenu })));

/** A press held this long is a hold (the row's or picture's own menu), not a tap. */
const HOLD_MS = 450;

/** Fetch someone's Moments and open the viewer on the first one not yet watched, growing out of `from`. */
export function useOpenMoments(address: string | null | undefined) {
  const { t } = useTranslation();
  const auth = useContext(AuthContext);
  const isAuthenticated = !!auth?.isAuthenticated;
  const walletAddress = auth?.walletAddress ?? null;
  const openViewer = useStoriesStore(s => s.openViewer);
  const busy = useRef(false);
  return async (from: HTMLElement | null) => {
    if (!address || busy.current) return;
    busy.current = true;
    const rect = from?.getBoundingClientRect() ?? null;
    try {
      const { author, items } = await getUserStories(address, isAuthenticated);
      const ready = playable(items);
      if (!author || !ready.length) {
        refreshMomentPeeks([address]);
        toast(t('stories.momentEnded', { defaultValue: 'That Story has ended' }));
        return;
      }
      const own = !!walletAddress && walletAddress.toLowerCase() === author.address.toLowerCase();
      openViewer(
        [{ author, own, following: false, seen: ready.every(i => i.viewed), latestAt: ready[ready.length - 1].createdAt, items: ready }],
        0,
        { from: rect },
      );
    } catch {
      toast.error(t('stories.momentOpenFailed', { defaultValue: "Couldn't open that Story" }));
    } finally {
      busy.current = false;
    }
  };
}

/** The Moment mark on one face, for callers that draw the face themselves. */
export function useFaceMoment(address: string | null | undefined): MomentPeek | null {
  const { storiesEnabled } = useStoriesEnabled();
  return useMomentPeek(storiesEnabled ? address : null);
}

interface MomentFaceProps {
  /** Wallet address of the person in the avatar. */
  address: string | null | undefined;
  children: ReactNode;
  className?: string;
  /** Name for the button label. */
  name?: string;
  /** Profile headers: the live ring's spinning light, white with a silver streak. */
  orbit?: boolean;
  /**
   * Profile headers: a tap asks "View Moment" or "View photo" instead of
   * playing the Moment straight away (owner 12-21, Requests 93920953).
   */
  onViewPhoto?: () => void;
}

/**
 * A tap on the outlined avatar opens the person's active Moments.
 */
export function MomentFace({ address, children, className, name, orbit = false, onViewPhoto }: MomentFaceProps) {
  const { t } = useTranslation();
  const peek = useFaceMoment(address);
  const open = useOpenMoments(address);
  const faceRef = useRef<HTMLSpanElement>(null);
  const downAt = useRef(0);
  const held = useRef(false);
  const { point, mounted, openAt, close } = useMenuPoint();

  const onClickCapture = (event: MouseEvent) => {
    // Clicks inside the Moment-or-photo menu (a portal) still bubble here.
    if (!faceRef.current?.contains(event.target as Node)) return;
    // A long press belongs to the row's or the picture's own hold menu.
    if (held.current) { held.current = false; return; }
    event.preventDefault();
    event.stopPropagation();
    if (onViewPhoto) {
      const box = faceRef.current?.getBoundingClientRect();
      openAt({ x: event.clientX || (box ? box.left + box.width / 2 : 0), y: event.clientY || (box ? box.bottom : 0) });
      return;
    }
    void open(faceRef.current);
  };

  return (
    <span
      ref={faceRef}
      data-moment-face={peek ? peek.state : undefined}
      onPointerDown={peek ? () => { downAt.current = Date.now(); held.current = false; if (onViewPhoto) void MessageMenu.preload(); } : undefined}
      onPointerUp={peek ? () => { held.current = Date.now() - downAt.current > HOLD_MS; } : undefined}
      onClickCapture={peek ? onClickCapture : undefined}
      aria-label={peek ? t('stories.watchMomentsOf', { defaultValue: "Watch {{name}}'s Stories", name: name || '' }) : undefined}
      className={cn('relative inline-flex shrink-0 align-top', peek && 'cursor-pointer', className)}
    >
      {children}
      {peek && onViewPhoto && mounted && (
        <Suspense fallback={null}>
          <MessageMenu
            point={point}
            onClose={close}
            quickReactions={null}
            label={t('profileImage.avatar', 'Profile picture')}
            actions={[
              { key: 'moment', label: t('profileImage.viewMoment', 'View story'), icon: <Play />, onSelect: () => { void open(faceRef.current); } },
              { key: 'view', label: t('profileImage.view', 'View photo'), icon: <Maximize2 />, onSelect: onViewPhoto },
            ]}
          />
        </Suspense>
      )}
      {peek && (
        <span
          aria-hidden
          data-moment-outline
          data-moment-orbit={orbit && peek.state === 'unseen' ? '' : undefined}
          data-close-friends={peek.closeFriends ? '' : undefined}
        />
      )}
    </span>
  );
}
