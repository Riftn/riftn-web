/**
 * A pinned community worn by the profile header: the community's
 * art as a soft colour wash behind the profile details, dissolving into
 * the community row with its logo, name and a way in.
 *
 * The featured community uses the same wash and strip at every screen size.
 */

import { Pin } from "lucide-react";
import { MediaControlIcon } from '@/components/app/video/MediaControlIcon';
import Users from "@/components/ui/cut-icons/communities";

import { useTranslation } from 'react-i18next';
import type { Community } from '@/hooks/use-communities';
import { storageImage } from '@/lib/media-url';

import { memberCountLabel } from '@/lib/member-count';
/**
 * The owner's top pin dresses the header when it has art. Without art it
 * leads the list as a card instead, so the chosen order always holds.
 */
export function featuredPinnedCommunity(pins: Array<{ communities?: Community | null }>): Community | null {
  const top = pins.find(pin => pin.communities)?.communities;
  return top?.banner_url ? top : null;
}

/** For the blurred copies: the blur throws away every detail, so a tiny picture looks the same and is there sooner. */
const SOFT_WIDTH = 160;

/** Sits behind the profile details; the parent must be positioned and isolated. */
export function PinnedCommunityWash({ community }: { community: Community }) {
  if (!community.banner_url) return null;
  return (
    <div data-pinned-wash aria-hidden className="pointer-events-none absolute inset-0 -z-10 overflow-hidden">
      <div
        className="absolute -inset-16 bg-cover bg-center"
        style={{ backgroundImage: `url(${storageImage(community.banner_url, SOFT_WIDTH)})` }}
      />
    </div>
  );
}

export function PinnedCommunityStrip({
  community,
  onOpen,
  onManagePins,
  onMore,
}: {
  community: Community;
  onOpen: () => void;
  /** Own profile only. */
  onManagePins?: () => void;
  /** The other pins open in a drawer instead of stacking in the header. */
  onMore?: () => void;
}) {
  const { t } = useTranslation();
  if (!community.banner_url) return null;
  return (
    <div data-pinned-strip data-keep-dark className="relative flex h-[72px] items-center gap-3 px-4 sm:px-6">
      {/* The art turns sharp gradually: three blurred copies, each a little
          sharper and lower than the last, then the picture itself. */}
      <div data-pinned-dissolve aria-hidden className="pointer-events-none absolute inset-x-0 bottom-0 -z-10">
        <div data-pinned-dissolve-layer="heavy"><div style={{ backgroundImage: `url(${storageImage(community.banner_url, SOFT_WIDTH)})` }} /></div>
        <div data-pinned-dissolve-layer="mid"><div style={{ backgroundImage: `url(${storageImage(community.banner_url, SOFT_WIDTH)})` }} /></div>
        <div data-pinned-dissolve-layer="soft"><div style={{ backgroundImage: `url(${storageImage(community.banner_url, 1100)})` }} /></div>
        <div data-pinned-dissolve-layer="sharp"><div style={{ backgroundImage: `url(${storageImage(community.banner_url, 1100)})` }} /></div>
        <div data-pinned-strip-shade />
      </div>
      <button
        type="button"
        onClick={onOpen}
        className="relative flex min-w-0 flex-1 items-center gap-3 text-left"
      >
        <span className="flex h-8 w-8 flex-shrink-0 items-center justify-center overflow-hidden rounded-[9px] bg-black/40 ring-1 ring-white/30">
          {community.avatar_url ? (
            <img src={storageImage(community.avatar_url, 64)} alt="" className="h-full w-full object-cover" loading="lazy" decoding="async" />
          ) : (
            <Users className="h-4 w-4 text-white/80" />
          )}
        </span>
        <span className="min-w-0">
          <span className="block truncate text-sm font-semibold text-white">{community.name}</span>
          <span className="flex items-center gap-1 text-xs text-white opacity-80">
            {onManagePins && <Pin className="h-3 w-3 flex-shrink-0" />}
            <span className="truncate">{onManagePins && <>{t('comments.pinnedBadge')} · </>}{memberCountLabel(t, community.member_count)}</span>
          </span>
        </span>
      </button>
      {onManagePins && (
        <button
          type="button"
          data-keep-dark
          onClick={onManagePins}
          aria-label={t('communities.pinToProfile')}
          data-media-icon
          data-on-media
          className="relative flex h-8 w-8 flex-shrink-0 items-center justify-center text-white"
        >
          <MediaControlIcon icon={Pin} size={16} />
        </button>
      )}
      <button
        type="button"
        data-keep-dark
        onClick={onOpen}
        className="relative h-8 flex-shrink-0 rounded-[10px] border border-white/20 bg-white/10 px-3 text-[13px] font-medium text-white backdrop-blur-md transition-colors hover:bg-white/20"
      >
        {t('wallet.view')}
      </button>
      {onMore && (
        <button
          type="button"
          data-keep-dark
          onClick={onMore}
          className="relative h-8 flex-shrink-0 rounded-[10px] border border-white/20 bg-white/10 px-3 text-[13px] font-medium text-white backdrop-blur-md transition-colors hover:bg-white/20"
        >
          {t('communities.pinnedMore')}
        </button>
      )}
    </div>
  );
}
