import React, { lazy, Suspense } from 'react';
import { useTranslation } from 'react-i18next';
import { X } from 'lucide-react';
import { useCommunity, useIsCommunityMember, isMembershipLoading } from '@/hooks/use-communities';
import { isEffectivelyActive } from '@/hooks/use-community-admin';
import { PUBLIC_CHAT_CALL_ID } from '@/lib/group-call';

const CommunityChat = lazy(() => import('@/components/app/communities/CommunityChat').then(m => ({ default: m.CommunityChat })));
const PublicChat = lazy(() => import('@/components/app/chat/PublicChat').then(m => ({ default: m.PublicChat })));

/**
 * The group's own chat, open beside a group call: a side panel next to the
 * call window on computers, a sheet over the lower part of the call on
 * phones. It is the same chat as the group's page (CommunityChat, or Public
 * Chat for Riftn's main room), so lines sent here land there too. The call
 * keeps going underneath; closing the panel changes nothing about the call.
 */
export function CallRoomChat({ groupId, groupName, onClose }: { groupId: string; groupName: string; onClose: () => void }) {
  const { t } = useTranslation();
  const isPublic = groupId === PUBLIC_CHAT_CALL_ID;
  return (
    <aside className="call-room-chat" aria-label={t('calls.roomChat', { defaultValue: 'Chat' })}>
      <div className="call-room-chat__head">
        <span className="call-room-chat__grip" aria-hidden />
        <div className="call-room-chat__title">
          <span>{t('calls.roomChat', { defaultValue: 'Chat' })}</span>
          <span className="call-room-chat__group">{groupName}</span>
        </div>
        <button type="button" className="call-room-chat__close" onClick={onClose} aria-label={t('common.close', 'Close')} title={t('common.close', 'Close')}>
          <X className="h-4 w-4" />
        </button>
      </div>
      <div className="call-room-chat__body">
        <Suspense fallback={null}>
          {isPublic ? <PublicChat embedded onBack={onClose} /> : <GroupChat groupId={groupId} onClose={onClose} />}
        </Suspense>
      </div>
    </aside>
  );
}

function GroupChat({ groupId, onClose }: { groupId: string; onClose: () => void }) {
  const { data: community } = useCommunity(groupId);
  const membershipQuery = useIsCommunityMember(groupId);
  if (!community) return null;
  return (
    <CommunityChat
      fill
      communityId={community.id}
      community={community}
      membership={membershipQuery.data}
      isMember={isEffectivelyActive(membershipQuery.data)}
      membershipLoading={isMembershipLoading(membershipQuery)}
      onLeave={onClose}
    />
  );
}
