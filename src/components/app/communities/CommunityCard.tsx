import { useTranslation as _useCopy } from 'react-i18next';
import { walledRow } from '@/components/ErrorBoundary';
import { Crown } from "lucide-react";
import { EntityRowCover } from '@/components/app/covers/EntityCover';
import Users from "@/components/ui/cut-icons/communities";
import Lock from "@/components/ui/cut-icons/privacy";
import { DescriptionWithLinks } from "./DescriptionWithLinks";

import { useTranslation } from 'react-i18next';
import type { Community } from '@/hooks/use-communities';
import { storageImage, deviceWidth } from '@/lib/media-url';
import { useAppTheme } from '@/contexts/ThemeContext';
import { isLightChoice } from '@/lib/theme-light';

import { memberCountLabel } from '@/lib/member-count';
interface CommunityCardProps {
  community: Community;
  isMember: boolean;
  role?: string;
  unreadCount?: number;
  onClick: () => void;
}

export const CommunityCard = walledRow(function CommunityCard({ community, isMember, role, unreadCount, onClick }: CommunityCardProps) {
  const { t: _copy } = _useCopy();
  const { t } = useTranslation();
  const { theme, themeChoice } = useAppTheme();
  const isLight = isLightChoice(themeChoice);
  const isOwner = role === 'owner';
  const description = community.description?.trim() === community.name?.trim() ? '' : community.description || '';

  return (
    <button
      data-community-card
      data-keep-dark={theme === 'immersive' && isLight && community.banner_url ? '' : undefined}
      data-item-menu={`/app/communities/${community.slug}`} onClick={onClick}
      className="w-full flex items-center gap-3 p-3 rounded-xl bg-white/[0.04] border border-white/[0.08] hover:bg-white/[0.08] transition-colors text-left relative overflow-hidden"
    >
      {community.banner_url ? (
        <div
          data-community-cover
          className="absolute inset-0 pointer-events-none"
          style={{
            backgroundImage: `url(${storageImage(community.banner_url, deviceWidth(360))})`,
            backgroundSize: 'cover',
            backgroundPosition: 'center',
            opacity: 0.42,
            maskImage: 'linear-gradient(to right, transparent 30%, black 70%)',
            WebkitMaskImage: 'linear-gradient(to right, transparent 30%, black 70%)',
          }}
        />
      ) : <EntityRowCover kind="community" id={community.id} title={community.name} />}
      <div data-community-art className="relative w-12 h-12 rounded-xl bg-white/[0.08] flex items-center justify-center flex-shrink-0">
       <div className="w-full h-full rounded-xl overflow-hidden flex items-center justify-center">
        {community.avatar_url ? (
          <img src={storageImage(community.avatar_url, deviceWidth(48))} alt={community.name} className="w-full h-full object-cover rounded-lg" loading="lazy" decoding="async" />
        ) : (
          <Users className="w-5 h-5 text-zinc-500" />
        )}
       </div>
        {unreadCount !== undefined && unreadCount > 0 && (
          <span data-unread-chip className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 flex items-center justify-center bg-red-500 text-white text-[10px] font-bold rounded-full z-10 leading-none">
            {unreadCount > 99 ? '99+' : unreadCount}
          </span>
        )}
      </div>

      <div className="relative flex-1 min-w-0">
        <div className="flex items-center gap-1.5">
          <span className="text-white font-semibold text-sm truncate">{community.name}</span>
          {community.is_private && <Lock className="w-3 h-3 text-zinc-500 flex-shrink-0" />}
        </div>
        {description ? (
          <DescriptionWithLinks text={description} singleLine className="text-xs text-white" />
        ) : null}
        <div className="flex items-center gap-3 mt-0.5">
          <span className="text-white text-xs">{memberCountLabel(t, community.member_count)}</span>
          {isMember && (
            isOwner ? (
              <span className={`flex items-center gap-1 text-xs ${isLight ? 'text-zinc-600' : 'text-zinc-300'}`}>
                <Crown className="w-3 h-3" />{_copy("copy.4b1b8aa3608a", { defaultValue: "Owner" })}</span>
            ) : (
              <span data-community-joined className={`text-xs ${isLight ? 'text-zinc-600' : 'text-zinc-300'}`}>{t('communities.joined')}</span>
            )
          )}
        </div>
      </div>
    </button>
  );
}, (props) => props.community, 'CommunityCard');
