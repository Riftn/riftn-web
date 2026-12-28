/**
 * Play all, at the top of a playlist or a Bookmarks folder.
 *
 * Music plays in the corner player and keeps going through the list while you
 * browse, until you close it. Videos play in the full-screen viewer, the next
 * one starting when the last ends. A list holding both gets one button for
 * each; a list of one kind gets Play all and Shuffle.
 *
 * `loadAll` fetches the rest of a long list first, so Play all covers every
 * post, not only the page on screen.
 */

import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Loader2, Music, Play, Shuffle } from 'lucide-react';
import { KitButton } from '@/components/app/page-kit/PageKit';
import { playPlaylistMusic, playPlaylistVideos, playlistMedia, type PlaylistLabels } from '@/lib/playlist-play';

type Kind = 'music' | 'videos';
type Busy = `${Kind}:${'play' | 'shuffle'}` | null;

export function PlaylistPlayButtons({
  posts,
  loadAll,
  className,
}: {
  posts: readonly unknown[];
  loadAll?: () => Promise<readonly unknown[]>;
  className?: string;
}) {
  const { t } = useTranslation();
  const untitled = t('audioPost.untitled');
  const creator = t('audioPost.creator');
  const labels: PlaylistLabels = useMemo(() => ({ untitled, creator }), [untitled, creator]);
  const shown = useMemo(() => playlistMedia(posts, labels), [posts, labels]);
  const [busy, setBusy] = useState<Busy>(null);

  const hasMusic = shown.tracks.length > 0;
  const hasVideos = shown.videos.length > 0;
  if (!hasMusic && !hasVideos) return null;

  const start = async (kind: Kind, shuffle: boolean) => {
    if (busy) return;
    setBusy(`${kind}:${shuffle ? 'shuffle' : 'play'}`);
    try {
      const rows = loadAll ? await loadAll().catch(() => posts) : posts;
      const media = rows === posts ? shown : playlistMedia(rows, labels);
      if (kind === 'music') await playPlaylistMusic(media.tracks.length ? media.tracks : shown.tracks, shuffle);
      else playPlaylistVideos(media.videos.length ? media.videos : shown.videos, shuffle);
    } finally {
      setBusy(null);
    }
  };

  const icon = (key: Busy, Glyph: typeof Play, filled = false) =>
    busy === key
      ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
      : <Glyph className="h-4 w-4" aria-hidden {...(filled ? { fill: 'currentColor' } : {})} />;

  if (hasMusic && hasVideos) {
    return (
      <div className={className ?? 'flex flex-wrap items-center gap-2'} data-playlist-play>
        <KitButton onClick={() => void start('music', false)}>
          {icon('music:play', Music)}
          {t('audioPost.playMusic', { defaultValue: 'Play music' })}
        </KitButton>
        <KitButton variant="quiet" onClick={() => void start('videos', false)}>
          {icon('videos:play', Play, true)}
          {t('audioPost.playVideos', { defaultValue: 'Play videos' })}
        </KitButton>
      </div>
    );
  }

  const kind: Kind = hasMusic ? 'music' : 'videos';
  return (
    <div className={className ?? 'flex flex-wrap items-center gap-2'} data-playlist-play>
      <KitButton onClick={() => void start(kind, false)}>
        {icon(`${kind}:play`, Play, true)}
        {t('audioPost.playAll', { defaultValue: 'Play all' })}
      </KitButton>
      <KitButton variant="quiet" onClick={() => void start(kind, true)}>
        {icon(`${kind}:shuffle`, Shuffle)}
        {t('audioPost.shuffle', { defaultValue: 'Shuffle' })}
      </KitButton>
    </div>
  );
}
