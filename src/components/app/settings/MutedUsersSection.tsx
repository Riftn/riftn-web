import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import VolumeX from '@/components/ui/cut-icons/mute';
import { Button } from '@/components/ui/button';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { useAuth } from '@/contexts/AuthContext';
import { getMuteList, unmuteUser, type MutedUser } from '@/lib/api/dehub/mutes';
import { buildAvatarUrl } from '@/lib/media-url';
import { cn } from '@/lib/utils';
import { SETTINGS_CONTROL_CLASS, SETTINGS_HEADING_CLASS } from './SettingsRow';
import { personName } from '@/lib/person-name';
import { ProfileFaceLink } from '@/components/app/ProfileFaceLink';
import { LoadFailed } from '@/components/app/LoadFailed';
import { PageRowsLoading } from '@/components/app/page-kit/PageRowsLoading';

/**
 * Settings > Privacy > Muted Accounts: everyone muted from a profile, post or
 * story menu, each with Unmute. Shares the feed filter's ['mute-list'] cache,
 * so an unmute brings their posts back without a reload. Notification-only
 * mutes live under Notifications (MutedNotificationAccounts).
 */
export function MutedUsersSection() {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const { isAuthenticated } = useAuth();
  const [busy, setBusy] = useState<string | null>(null);

  const { data, isLoading, isLoadingError, refetch } = useQuery({
    queryKey: ['mute-list'],
    queryFn: getMuteList,
    enabled: isAuthenticated,
    staleTime: 60_000,
  });
  if (!isAuthenticated) return null;
  const items = data ?? [];

  const handleUnmute = async (user: MutedUser) => {
    setBusy(user.address);
    try {
      await unmuteUser(user.address);
      queryClient.setQueryData<MutedUser[]>(['mute-list'], (old) => (old ?? []).filter(u => u.address !== user.address));
      for (const group of ['mute-list', 'unified-feed', 'dehub-feed']) {
        void queryClient.invalidateQueries({ queryKey: [group] });
      }
      const name = personName(user);
      toast.success(t('mutedPosts.unmuted', { name, defaultValue: 'Unmuted {{name}}' }));
    } catch {
      toast.error(t('mutedPosts.failed', 'Couldn’t unmute. Try again.'));
    } finally {
      setBusy(null);
    }
  };

  return (
    <div>
      <h3 className={SETTINGS_HEADING_CLASS}>
        <VolumeX className="size-4" />
        {t('mutedPosts.title', 'Muted accounts')}
      </h3>
      <p className="mb-3 text-sm text-zinc-500">
        {t('mutedPosts.hint', 'Their posts stay out of your feeds. They are never told.')}
      </p>
      {isLoading ? (
        <PageRowsLoading rows={2} round />
      ) : isLoadingError ? (
        <LoadFailed onRetry={refetch} />
      ) : items.length === 0 ? (
        <p className="py-2 text-sm text-zinc-500">{t('mutedPosts.empty', "You haven't muted anyone.")}</p>
      ) : (
        <div className="divide-y divide-white/10">
          {items.map((user) => {
            const label = personName(user);
            const picture = user.avatarImageUrl ? buildAvatarUrl(user.address, user.avatarImageUrl, 80) : undefined;
            return (
              <div
                key={user.muteId || user.address}
                className="flex items-center justify-between gap-3 py-3"
              >
                <div className="flex min-w-0 items-center gap-3">
                  <ProfileFaceLink person={user} name={label}>
                    <Avatar className="size-9">
                      <AvatarImage src={picture} />
                      <AvatarFallback className="bg-zinc-700 text-xs text-white">
                        {(user.username || user.address)?.[0]?.toUpperCase() || '?'}
                      </AvatarFallback>
                    </Avatar>
                  </ProfileFaceLink>
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-white">{label}</p>
                    {user.username && <p className="truncate text-xs text-zinc-500">@{user.username.replace('@', '')}</p>}
                  </div>
                </div>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className={cn(SETTINGS_CONTROL_CLASS, 'shrink-0')}
                  onClick={() => handleUnmute(user)}
                  loading={busy === user.address}
                >{t('mutedPosts.unmute', 'Unmute')}</Button>
              </div>
            );
          })}
        </div>
      )}
      <p className="mt-3 text-xs text-zinc-500">{t('mutedPosts.alertsLink', 'Muted notifications are under Notifications.')}</p>
    </div>
  );
}
