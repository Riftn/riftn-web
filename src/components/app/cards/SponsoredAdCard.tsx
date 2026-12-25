import { useTranslation as _useCopy } from 'react-i18next';
/**
 * SponsoredAdCard
 * ===============
 * Native-looking feed card for a served POVR ad (image / video / text
 * creative + headline + CTA). Visually matches organic cards — same radii,
 * type scale and theme-safe colors — with a clear "AD" pill. Impression
 * viewability (50% for 1s) and click beacons are handled by useAdImpression.
 */

import { useState, useRef } from 'react';
import { AdResponse } from '../ads/AdResponse';
import ExternalLink from "@/components/ui/cut-icons/open-externally";

import Play from "@/components/ui/cut-icons/play";

import { cn } from '@/lib/utils';
import type { ServedAd } from '@/lib/ads/povr';
import { useAdImpression } from '@/hooks/use-ad-serving';
import { usePersonLookup } from '@/hooks/use-person-name';
import { isRawId, personName, personUsername } from '@/lib/person-name';
import { buildAvatarUrl } from '@/lib/media-url';
import { BadgedName } from '@/components/app/BadgedName';
import { UserAvatar } from '@/components/app/UserAvatar';

interface SponsoredAdCardProps {
  ad: ServedAd;
  className?: string;
  /** Compact horizontal layout for narrow slots (related rails). */
  compact?: boolean;
}

export function SponsoredAdCard({ ad, className, compact = false }: SponsoredAdCardProps) {
  const { t: _copy } = _useCopy();
  const { ref, onClick } = useAdImpression(ad);
  const [videoPlaying, setVideoPlaying] = useState(false);
  const person = usePersonLookup(ad.advertiserWallet);
  // Never a wallet code: the company they typed, or who they are on Riftn.
  const name = isRawId(ad.advertiser) ? personName(person, '') : ad.advertiser;

  const video = useRef<HTMLVideoElement>(null);
  // Older ads were saved without a size, so take it from the picture itself.
  const [measured, setMeasured] = useState<number | null>(null);
  const ratio = ad.width && ad.height ? ad.width / ad.height : measured;
  const measure = (width: number, height: number) => { if (!(ad.width && ad.height) && width && height) setMeasured(width / height); };
  const still = ad.kind === 'video' ? ad.thumbnailUrl : ad.mediaUrl;
  const picture = still && (
    <img
      src={still}
      alt={ad.headline}
      className={cn('w-full', compact || ratio || ad.kind === 'video' ? 'h-full' : 'h-auto', compact ? 'object-cover' : 'object-contain')}
      loading="lazy"
      onLoad={(event) => measure(event.currentTarget.naturalWidth, event.currentTarget.naturalHeight)}
    />
  );
  const media = ad.kind !== 'text' && ad.mediaUrl ? (
    <div
      className={cn('relative mx-auto w-full overflow-hidden rounded-xl bg-black/20', compact && 'aspect-video')}
      // Every shape shows whole. A tall one gets narrower instead of being cut.
      style={compact ? undefined : {
        aspectRatio: ratio ?? (ad.kind === 'video' ? 16 / 9 : undefined),
        maxWidth: ratio ? `calc(min(80vh, 720px) * ${ratio})` : undefined,
      }}
    >
      {ad.kind !== 'video' ? picture : videoPlaying ? (
        <video ref={video}
          src={ad.mediaUrl}
          poster={ad.thumbnailUrl ?? undefined}
          className={cn('w-full h-full', compact ? 'object-cover' : 'object-contain')}
          onLoadedMetadata={(event) => measure(event.currentTarget.videoWidth, event.currentTarget.videoHeight)}
          autoPlay
          muted
          loop
          playsInline
          controls
        />
      ) : (
        <button
          type="button"
          className="relative block w-full h-full group"
          onClick={(e) => { e.stopPropagation(); setVideoPlaying(true); }}
          aria-label={_copy("copy.eebc59403cd4", { defaultValue: "Play ad video" })}
        >
          {picture || <video src={ad.mediaUrl} className="w-full h-full object-contain" muted playsInline preload="metadata"
            onLoadedMetadata={(event) => measure(event.currentTarget.videoWidth, event.currentTarget.videoHeight)} />}
          <span className="absolute inset-0 flex items-center justify-center">
            <span className="w-12 h-12 rounded-xl bg-black/60 backdrop-blur flex items-center justify-center group-hover:scale-110 transition-transform">
              <Play className="w-5 h-5 text-white ml-0.5" fill="currentColor" />
            </span>
          </span>
        </button>
      )}
    </div>
  ) : null;

  return <>
    <div
      ref={ref}
      className={cn('w-full cursor-pointer select-none', className)}
      onClick={onClick}
      role="link"
      tabIndex={0}
      onKeyDown={(e) => { if (e.key === 'Enter') onClick(); }}
    >
      {/* Advertiser row */}
      <div className="flex items-center gap-2 mb-2">
        <UserAvatar name={name || '?'} handle={personUsername(person)} avatarUrl={person?.address ? buildAvatarUrl(person.address, person.avatarImageUrl) : undefined} size="sm" className="shrink-0" />
        <div className="min-w-0 flex-1">
          <BadgedName
            lookupId={ad.advertiserWallet}
            className="text-sm font-semibold text-foreground"
            wrapperClassName="flex"
          >
            {name || '\u00a0'}
          </BadgedName>
          <p className="text-[11px] text-muted-foreground">{_copy("copy.c01d19506818", { defaultValue: "Sponsored" })}</p>
        </div>
        <span className="shrink-0 rounded-md border border-current px-1.5 py-0.5 text-[11px] font-bold leading-none text-foreground">{_copy("copy.c7bf4bbdbcd8", { defaultValue: "AD" })}</span>
      </div>

      {media}

      {/* Copy + CTA */}
      <div className={cn('space-y-1.5', media && (ad.headline || ad.body || ad.ctaUrl) ? 'pt-3' : '')}>
        {ad.headline && <h4 className="text-sm font-semibold text-foreground leading-snug">{ad.headline}</h4>}
        {ad.body && (
          <p className="text-sm text-muted-foreground leading-snug line-clamp-3">{ad.body}</p>
        )}
        {ad.ctaUrl && (
          <button
            type="button"
            onClick={(e) => { e.stopPropagation(); onClick(); }}
            className={cn(
              'mt-2 inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-sm font-medium',
              'bg-foreground/10 hover:bg-foreground/15 text-foreground',
              'border border-foreground/10 transition-colors',
            )}
          >
            {ad.ctaLabel || _copy("copy.1445799c033a", { defaultValue: "Learn more" })}
            <ExternalLink className="w-3.5 h-3.5" />
          </button>
        )}
      </div>
    </div>
    {!!ad.token && <AdResponse key={ad.serveId} serve={ad.serveId} advertiser={name} pause={() => video.current?.pause()} />}
  </>;
}

export default SponsoredAdCard;
