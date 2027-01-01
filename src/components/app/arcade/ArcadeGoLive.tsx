/**
 * Go live from inside a game
 * ==========================
 * Every arcade game carries this button (in each game, not on the Arcade
 * page). It opens the normal Go Live sheet, nothing forked, with
 * "Playing <game>" filled in and the screen picker offering this tab; once
 * live, "Back to game" tucks the broadcast behind a small LIVE pill so the
 * game stays playable while it is streamed.
 *
 * A phone browser cannot share its screen at all, so there the same button
 * opens the sheet on the note that points to the app, which can.
 */
import React, { Suspense, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { warmLoginSheet } from '@/components/app/LoginModal';
import LiveIcon from '@/components/ui/cut-icons/live';
import { useAuth } from '@/contexts/AuthContext';
import type { ArcadeGame } from '@/config/arcade-games';
import { cn } from '@/lib/utils';

const loadGoLive = () =>
  import('@/components/app/modals/GoLiveModal').then((m) => ({ default: m.GoLiveModal }));
const GoLiveModal = React.lazy(loadGoLive);

/** Same feature test as the Go Live sheet: phones have no screen picker. */
const canShareScreen = () =>
  typeof navigator !== 'undefined' && typeof navigator.mediaDevices?.getDisplayMedia === 'function';

/** What a game stream is filed under, so it shows up with other gaming lives. */
const GAME_CATEGORIES = ['gaming'];

type GameWindow = Window & { TRENCHSTAR?: { captureCover?: () => Promise<string | null> } };

async function captureGameCover(frame?: HTMLIFrameElement | null): Promise<File | null> {
  try {
    const data = await (frame?.contentWindow as GameWindow | null)?.TRENCHSTAR?.captureCover?.();
    if (!data?.startsWith('data:image/jpeg;base64,')) return null;
    const bytes = Uint8Array.from(atob(data.split(',')[1]), c => c.charCodeAt(0));
    return new File([bytes], 'chartopia.jpg', { type: 'image/jpeg' });
  } catch {
    return null;
  }
}

export function ArcadeGameGoLive({ game, frameRef, beside }: { game: ArcadeGame; frameRef?: React.RefObject<HTMLIFrameElement | null>; /** Shares the button's corner, so the two never sit on each other. */ beside?: React.ReactNode }) {
  const { t } = useTranslation();
  const { walletAddress, openLoginModal } = useAuth();
  const [mounted, setMounted] = useState(false);
  const [open, setOpen] = useState(false);
  const [desktop] = useState(canShareScreen);
  const [opening, startOpening] = React.useTransition();

  const prepare = () => {
    if (!walletAddress) React.startTransition(warmLoginSheet);
    else if (!mounted) void loadGoLive().catch(() => {});
  };

  const [cover, setCover] = useState<File | null>(null);
  const [capturing, setCapturing] = useState(false);
  const chartopia = game.slug === 'trenchstar';
  // Phones: top corner, clear of the thumbsticks along the bottom. Riftoff keeps
  // health in the first corner and pause in the second, so it sits mid-edge there.
  const spot = game.slug === 'claude-of-duty'
    ? cn('top-1/3', desktop ? 'left-4' : 'left-3')
    : desktop ? 'bottom-4 left-4' : 'right-3 top-3';
  const start = async () => {
    if (!walletAddress) {
      startOpening(() => openLoginModal({ path: `/arcade/${game.slug}` }));
      return;
    }
    if (chartopia) {
      setCapturing(true);
      setCover(await captureGameCover(frameRef?.current));
      setCapturing(false);
    }
    // Let the button acknowledge the tap before rendering the streaming sheet.
    startOpening(() => {
      setMounted(true);
      setOpen(true);
    });
  };

  return (
    <>
      <div className={cn('absolute z-30 flex gap-2', spot, !desktop && game.slug !== 'claude-of-duty' && 'flex-row-reverse')}>
      {!open ? (
        <button
          type="button"
          data-on-media
          data-arcade-game-go-live
          onPointerEnter={event => { if (event.pointerType === 'mouse') prepare(); }}
          onPointerDown={prepare}
          onFocus={event => { if (event.currentTarget.matches(':focus-visible')) prepare(); }}
          disabled={capturing || opening}
          aria-busy={capturing || opening}
          onClick={start}
          className={cn(
            'flex h-10 items-center gap-2 rounded-[10px] bg-black/70 px-3 text-[13px] font-semibold text-white ring-1 ring-white/15 backdrop-blur-xl transition-transform active:scale-[0.97] [@media(hover:hover)]:hover:bg-black/85',
          )}
        >
          <LiveIcon className={cn('h-4 w-4 shrink-0', (capturing || opening) && 'animate-pulse')} />
          {t('arcade.goLive.button', { defaultValue: 'Go live' })}
        </button>
      ) : null}
      {beside}
      </div>
      {mounted ? (
        <Suspense fallback={open ? (
          <span role="status" className={cn('absolute z-30 rounded-[10px] bg-black/70 px-3 py-2 text-white', spot)}>
            {t('arcade.goLive.button', { defaultValue: 'Go live' })}…
          </span>
        ) : null}>
          <GoLiveModal
            isOpen={open}
            onClose={() => setOpen(false)}
            initialSource="screen"
            initialTitle={t('arcade.goLive.playing', { defaultValue: 'Playing {{game}}', game: game.title })}
            initialCategories={GAME_CATEGORIES}
            gameDock={desktop}
            gameDrawer={chartopia}
            initialCover={cover}
          />
        </Suspense>
      ) : null}
    </>
  );
}
