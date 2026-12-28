import { useState } from 'react';
import type { VideoItem } from '@/types/feed.types';
import { fitImage } from '@/lib/media-url';

/** Post covers fall back to a placeholder file, which is not a cover. */
export const songCover = (item: VideoItem) => (item.thumbnail && !item.thumbnail.includes('/placeholder.svg') ? item.thumbnail : undefined);

/** A song's cover, or a small record with the artist's picture on its label. */
export function DiscArt({ item }: { item: VideoItem }) {
  // The small copy first, then the picture as uploaded, then a record.
  const [coverTries, setCoverTries] = useState(0);
  const [labelFailed, setLabelFailed] = useState(false);
  const upload = songCover(item);
  const small = fitImage(upload, 64);
  const cover = coverTries === 0 ? small : coverTries === 1 && small !== upload ? upload : undefined;
  if (cover) return <span data-disc-art="cover"><img src={cover} alt="" loading="lazy" onError={() => setCoverTries((tries) => tries + 1)} /></span>;
  return (
    <span data-disc-art="record">
      <span>{item.channelAvatar && !labelFailed && <img src={fitImage(item.channelAvatar, 24)} alt="" loading="lazy" onError={() => setLabelFailed(true)} />}</span>
    </span>
  );
}
