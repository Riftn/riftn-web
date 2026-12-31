/**
 * MusicVideoModeSwitch
 * ====================
 * A music video in the Music charts can be listened to as a song or watched
 * as a video, like a music app's Song / Video switch. Both modes use the one
 * player underneath, so switching keeps the exact position and never plays
 * two copies of the sound: Song mode only hides the picture behind the
 * artwork (the creator's cover, otherwise the first frame poster).
 *
 * @module components/app/music/MusicVideoModeSwitch
 */

import { useState, type CSSProperties, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

export type MusicVideoMode = 'video' | 'song';

const MODE_KEY = 'riftn.musicVideoMode';

function readMode(): MusicVideoMode {
  try { return localStorage.getItem(MODE_KEY) === 'song' ? 'song' : 'video'; } catch { return 'video'; }
}

export function MusicVideoModeSwitch({ artwork, children }: { artwork?: string; children: ReactNode }) {
  const { t } = useTranslation();
  const [mode, setMode] = useState<MusicVideoMode>(readMode);
  const choose = (next: MusicVideoMode) => {
    setMode(next);
    try { localStorage.setItem(MODE_KEY, next); } catch { /* private mode */ }
  };
  const options: { value: MusicVideoMode; label: string }[] = [
    { value: 'song', label: t('music.modeSong', { defaultValue: 'Song' }) },
    { value: 'video', label: t('music.modeVideo', { defaultValue: 'Video' }) },
  ];
  return (
    <div
      data-music-video-mode={mode}
      style={artwork ? ({ '--music-song-art': `url("${artwork.replace(/"/g, '%22')}")` } as CSSProperties) : undefined}
    >
      <div data-music-mode-switch role="radiogroup" aria-label={t('music.modeLabel', { defaultValue: 'Play as' })}>
        {options.map(option => (
          <button
            key={option.value}
            type="button"
            role="radio"
            aria-checked={mode === option.value}
            onClick={() => choose(option.value)}
          >
            {option.label}
          </button>
        ))}
      </div>
      {children}
    </div>
  );
}
