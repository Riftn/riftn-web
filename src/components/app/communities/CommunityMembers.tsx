import { personMenu } from '@/lib/item-menu';
import { useSurfaceDraft, draftIdentity } from '@/hooks/use-surface-draft';
/**
 * Community Members tab
 * ======================
 * The public roster. Every moderation action moved into the Manage panel, which
 * is where the join queue, the ban list and the per-member actions now live —
 * this tab just shows who is here and offers moderators a way in.
 */

import { startTransition, useEffect, useMemo, useState } from 'react';
import { Crown, Shield } from "lucide-react";
import { LoadsAhead } from '@/components/app/LoadsAhead';
import VolumeX from "@/components/ui/cut-icons/mute";

import User from "@/components/ui/cut-icons/profile";
import Settings2 from "@/components/ui/cut-icons/settings";

import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import type { Community, CommunityMember } from '@/hooks/use-communities';
import { usePendingCommunityMembers } from '@/hooks/use-communities';
import { useCommunityAbilities, isAdminBadgeHidden } from '@/hooks/use-community-admin';
import { useDeHubProfile } from '@/hooks/use-dehub-profile';
import { useMemberNameSearch } from '@/hooks/use-member-name-search';
import { OnlineDot } from '@/components/app/chat/OnlineDot';
import { LastSeenLine } from '@/components/app/chat/LastSeenLine';
import { BadgedName } from '@/components/app/BadgedName';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { AppState } from '@/components/app/AppState';
import { profilePath } from '@/lib/profile-path';
import { personName, shortWallet } from '@/lib/person-name';
import { LoadFailed } from '@/components/app/LoadFailed';
import { PageRowsLoading } from '@/components/app/page-kit/PageRowsLoading';

interface CommunityMembersProps {
  members: CommunityMember[];
  loading?: boolean;
  /** Set when the members could not load. */
  onRetry?: () => unknown;
  community: Community;
  membership: CommunityMember | null | undefined;
  onManage: () => void;
  showPresence?: boolean;
}

const PAGE_SIZE = 30;

function MemberRow({ member, anonymous, showPresence, onIndex }: { member: CommunityMember; anonymous: boolean; showPresence: boolean; onIndex: (address: string, text: string) => void }) {
  const navigate = useNavigate();
  const { t } = useTranslation();
  const { data: profile, isPending } = useDeHubProfile({ userId: member.wallet_address });
  useEffect(() => {
    if (profile) onIndex(member.wallet_address, `${profile.name ?? ''} ${profile.handle ?? ''}`.toLowerCase());
  }, [profile, member.wallet_address, onIndex]);

  const roleIcon = member.role === 'owner'
    ? <Crown className="w-3.5 h-3.5 text-amber-400" />
    : member.role === 'admin' && !anonymous
    ? <Shield className="w-3.5 h-3.5 text-blue-400" />
    : null;

  const displayName = personName(profile, shortWallet(member.wallet_address));
  const handle = profile?.handle;
  const avatarUrl = profile?.avatarUrl;
  const isMuted = !!member.muted_until && new Date(member.muted_until).getTime() > Date.now();
  const title = member.role === 'admin' && !anonymous
    ? (member.custom_title || t('communities.admin', { defaultValue: 'Admin' }))
    : null;

  return (
    <button
      {...personMenu(handle)} onClick={() => { if (handle) navigate(profilePath(handle.replace('@', ''))); }}
      className="w-full flex items-center gap-3 p-2.5 rounded-xl hover:bg-white/[0.06] transition-colors text-left"
    >
      <div className="w-9 h-9 rounded-lg bg-white/[0.08] flex items-center justify-center overflow-hidden flex-shrink-0">
        {avatarUrl ? (
          <img src={avatarUrl} alt="" className="w-full h-full object-cover" />
        ) : (
          <User className="w-4 h-4 text-zinc-500" />
        )}
      </div>
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-1.5">
          <BadgedName
            address={member.wallet_address}
            badgeBalance={profile?.badgeBalance}
            username={handle}
            className="text-white text-sm font-medium"
          >
            {isPending ? <span className="block h-3.5 w-28 my-[3px] rounded theme-skeleton" /> : displayName}
          </BadgedName>
          {showPresence && <OnlineDot address={member.wallet_address} />}
          {roleIcon}
          {isMuted && (
            <span className="flex items-center gap-1 text-amber-400 text-[11px] px-1.5 py-0.5 rounded-md bg-amber-500/10">
              <VolumeX className="w-3 h-3" />
              {t('communities.muted', { defaultValue: 'Muted' })}
            </span>
          )}
        </div>
        {isPending ? <span className="block h-3 w-20 my-1.5 rounded theme-skeleton" /> : handle && <span className="text-zinc-500 text-xs">{handle}</span>}
        {showPresence && <LastSeenLine address={member.wallet_address} customs={profile?.customs} />}
      </div>
      {title ? (
        <span className="text-zinc-500 text-xs flex-shrink-0">{title}</span>
      ) : member.role === 'owner' ? (
        <span className="text-zinc-500 text-xs flex-shrink-0 capitalize">{member.role}</span>
      ) : null}
    </button>
  );
}

export function CommunityMembers({ members, loading, onRetry, community, membership, onManage, showPresence = false }: CommunityMembersProps) {
  const { t } = useTranslation();
  const abilities = useCommunityAbilities(community, membership);
  const [query, setQuery] = useSurfaceDraft("components/app/communities/CommunityMembers.tsx:query", '', draftIdentity(community));
  const [visible, setVisible] = useState(PAGE_SIZE);
  const showMore = () => startTransition(() => setVisible(v => v + PAGE_SIZE));

  // Only moderators can read the queue, so only ask for it when it will resolve.
  const { data: pendingMembers = [] } = usePendingCommunityMembers(
    abilities.can('restrict_members') ? community.id : undefined,
  );

  const roleOrder: Record<string, number> = { owner: 0, admin: 1, member: 2 };
  const sorted = useMemo(
    () => [...members].sort((a, b) => (roleOrder[a.role] ?? 3) - (roleOrder[b.role] ?? 3)),
    [members],
  );

  const { index, matches, searching } = useMemberNameSearch(query);
  const filtered = useMemo(() => sorted.filter(m => matches(m.wallet_address)), [sorted, matches]);

  return (
    <div className="space-y-3">
      {abilities.canManage && (
        <div className="flex items-center justify-between gap-3 rounded-[10px] px-2 py-2">
          <div className="min-w-0">
            <div className="text-white text-sm font-medium">
              {t('communities.manageMembers', { defaultValue: 'Manage members' })}
            </div>
            {pendingMembers.length > 0 && (
              <div className="text-zinc-500 text-xs">
                {t('communities.pendingRequestsShort', {
                  defaultValue: 'Waiting for approval: {{count}}',
                  count: pendingMembers.length,
                })}
              </div>
            )}
          </div>
          <Button
            size="sm"
            variant="ghost"
            onClick={onManage}
            className="rounded-xl h-9 px-3 gap-1.5 bg-white/10 border border-white/20 text-white hover:bg-white/15 flex-shrink-0"
          >
            <Settings2 className="w-3.5 h-3.5" />
            {t('communities.manageButton', { defaultValue: 'Manage' })}
            {pendingMembers.length > 0 && (
              <span data-unread-chip className="min-w-[18px] h-[18px] px-1 flex items-center justify-center bg-red-500 text-white text-[10px] font-bold rounded-full leading-none">
                {pendingMembers.length > 99 ? '99+' : pendingMembers.length}
              </span>
            )}
          </Button>
        </div>
      )}

      {members.length > PAGE_SIZE && (
        <Input
          type="search"
          value={query}
          onChange={e => { setQuery(e.target.value); setVisible(PAGE_SIZE); }}
          placeholder={t('communities.manage.searchMembers', { defaultValue: 'Search members' })}
          aria-label={t('communities.manage.searchMembers', { defaultValue: 'Search members' })}
          className="rounded-xl bg-white/[0.06] border-white/[0.1] text-white placeholder:text-zinc-600"
        />
      )}

      <div className="space-y-1">
        {filtered.slice(0, visible).map(member => (
          <MemberRow key={member.id} member={member} onIndex={index} showPresence={showPresence} anonymous={isAdminBadgeHidden(member, abilities)} />
        ))}
      </div>

      {loading && <PageRowsLoading rows={6} round noTail />}
      {onRetry && <LoadFailed onRetry={onRetry} />}
      {filtered.length === 0 && !searching && !loading && !onRetry && (
        <AppState
          icon={query ? 'search' : 'subscriptions'}
          title={community.is_private && members.length === 0
            ? t('communities.joinToSeeMembers', { defaultValue: 'Join this community to see its members' })
            : t('communities.noMembersFound', { defaultValue: 'No members found' })}
          kind={query ? 'search-empty' : 'empty'}
          size="compact"
        />
      )}

      {visible < filtered.length && (
        <LoadsAhead onReach={showMore} shown={visible}>
          <Button
            variant="ghost"
            onClick={showMore}
            className="w-full rounded-xl h-9 text-zinc-400 hover:text-white border border-white/[0.08]"
          >
            {t('communities.showMore', { defaultValue: 'Show more' })}
          </Button>
        </LoadsAhead>
      )}
    </div>
  );
}
