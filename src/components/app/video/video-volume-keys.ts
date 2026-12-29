import { useCallback, useState } from 'react';
import { setVolume, useMediaVolume } from '@/lib/video-preferences';

// Resolve ownership at keydown, independent of the order cards mounted in.
// A paused card under the pointer still blocks a different focused player.
export function volumeKeyOwner(event: KeyboardEvent, frame: HTMLElement | null, focused: boolean, fullscreen: boolean) {
  if (event.defaultPrevented || event.shiftKey || event.altKey || event.metaKey || event.ctrlKey) return null;
  if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return null;
  const target = event.target;
  if (target instanceof HTMLElement && (target.isContentEditable ||
    target.closest('input, textarea, select, button, a, [role="button"], [role="slider"], [role="menu"], [role="dialog"], [role="textbox"], [role="listbox"]'))) return null;
  if (fullscreen) return 'focus';
  if (document.fullscreenElement || document.querySelector('[data-video-fullscreen]')) return null;
  const hovered = document.querySelector('[data-video-volume-frame]:hover');
  if (hovered) return hovered === frame ? 'hover' : null;
  return focused ? 'focus' : null;
}

// A hover adjustment belongs to this clip. The regular controls still save
// the shared preference and return the card to following that preference.
export function useCardVolume(videoId: string) {
  const shared = useMediaVolume();
  const [local, setLocal] = useState<{ id: string; level: number } | null>(null);
  const volume = local?.id === videoId ? local.level : shared;
  const changeVolume = useCallback((level: number, hovered: boolean) => {
    if (hovered) setLocal({ id: videoId, level });
    else {
      setLocal(null);
      setVolume(level);
    }
  }, [videoId]);
  return { volume, changeVolume };
}
