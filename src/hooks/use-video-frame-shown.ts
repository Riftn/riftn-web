import { useEffect, useState, type RefObject } from 'react';

type FrameVideo = HTMLVideoElement & {
  requestVideoFrameCallback?: (callback: () => void) => number;
  cancelVideoFrameCallback?: (handle: number) => void;
};

/**
 * Whether the player a card holds is drawing the clip itself yet.
 *
 * A card keeps its cover behind the player so nothing is ever blank. A cover is
 * rarely the exact shape of its clip (749x1331 beside 360x640), so once the clip
 * is up the cover sticks out by a fraction of a pixel and draws a thin still
 * line down each side of it. Cards drop the cover when this turns true, and get
 * it back when the media is taken off the player or another card takes it.
 */
export function useVideoFrameShown(videoRef: RefObject<HTMLVideoElement | null>, holdsPlayer: boolean): boolean {
  const [shown, setShown] = useState(false);

  useEffect(() => {
    const video = holdsPlayer ? (videoRef.current as FrameVideo | null) : null;
    if (!video) {
      setShown(false);
      return;
    }
    let handle: number | null = null;
    const show = () => { handle = null; setShown(true); };
    const showIfMoving = () => { if (video.currentTime > 0 && video.readyState >= 2) setShown(true); };
    const waitForFrame = () => {
      if (handle == null && video.requestVideoFrameCallback) handle = video.requestVideoFrameCallback(show);
    };
    const reset = () => { setShown(false); waitForFrame(); };

    // A clip handed over part way through already has its picture up, and a
    // paused one paints no new frame to wait for.
    setShown(video.currentTime > 0 && video.readyState >= 2);
    waitForFrame();
    // Browsers without frame callbacks: the clock moving is the next best sign.
    video.addEventListener('timeupdate', showIfMoving);
    video.addEventListener('emptied', reset);
    return () => {
      if (handle != null) video.cancelVideoFrameCallback?.(handle);
      video.removeEventListener('timeupdate', showIfMoving);
      video.removeEventListener('emptied', reset);
    };
  }, [videoRef, holdsPlayer]);

  return shown;
}
