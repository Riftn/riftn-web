import { useState } from 'react';
import { fitImage } from '@/lib/media-url';
import './audio-row.css';

/** A small record for a song without a cover, with the artist's picture on its label. */
export function SongRecord({ artist, size = 72 }: { artist?: string; size?: number }) {
  const [failed, setFailed] = useState<string>();
  return (
    <span data-audio-row-record aria-hidden="true" style={size === 72 ? undefined : { width: size, height: size }}>
      <span style={size === 72 ? undefined : { width: '40%', height: '40%' }}>
        {artist && failed !== artist && <img src={fitImage(artist, 32)} alt="" loading="lazy" onError={() => setFailed(artist)} />}
      </span>
    </span>
  );
}
