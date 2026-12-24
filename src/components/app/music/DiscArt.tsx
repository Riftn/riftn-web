import { useState } from 'react';
import type { VideoItem } from '@/types/feed.types';

/** Post covers fall back to a placeholder file, which is not a cover. */
export const songCover = (item: VideoItem) => (item.thumbnail && !item.thumbnail.includes('/placeholder.svg') ? item.thumbnail : undefined);

/** A song's cover, or a small record with the artist's picture on its label. */
export function DiscArt({ item }: { item: VideoItem }) {
  const [coverFailed, setCoverFailed] = useState(false);
  const [labelFailed, setLabelFailed] = useState(false);
  const cover = coverFailed ? undefined : songCover(item);
  if (cover) return <span data-disc-art="cover"><img src={cover} alt="" loading="lazy" onError={() => setCoverFailed(true)} /></span>;
  return (
    <span data-disc-art="record">
      <span>{item.channelAvatar && !labelFailed && <img src={item.channelAvatar} alt="" loading="lazy" onError={() => setLabelFailed(true)} />}</span>
    </span>
  );
}
