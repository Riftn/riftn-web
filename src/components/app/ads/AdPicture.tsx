import { Type } from 'lucide-react';
import type { AdCreative } from '@/lib/ads/povr';

/** An ad's picture, or a letter tile for a words-only ad. */
export function AdPicture({ creative, wide }: { creative?: Pick<AdCreative, 'kind' | 'media_url' | 'thumbnail_url'> | null; wide?: boolean }) {
  const image = creative?.kind === 'video' ? creative.thumbnail_url : creative?.media_url;
  return (
    <span className="ads-picture" data-wide={wide || undefined}>
      {image ? <img src={image} alt="" loading="lazy" decoding="async" />
        : creative?.kind === 'video' && creative.media_url ? <video src={creative.media_url} muted playsInline preload="metadata" />
          : <Type className="size-5" aria-hidden />}
    </span>
  );
}
