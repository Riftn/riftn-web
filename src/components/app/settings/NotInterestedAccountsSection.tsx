import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { EyeOff } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { useAuth } from '@/contexts/AuthContext';
import { apiCall } from '@/lib/api/dehub/core';
import { buildAvatarUrl } from '@/lib/media-url';
import { cn } from '@/lib/utils';
import { personName } from '@/lib/person-name';
import { SETTINGS_CONTROL_CLASS, SETTINGS_HEADING_CLASS } from './SettingsRow';
import { ProfileFaceLink } from '@/components/app/ProfileFaceLink';
import { LoadFailed } from '@/components/app/LoadFailed';

interface NotInterestedAccount {
  address: string;
  username?: string | null;
  displayName?: string | null;
  avatarImageUrl?: string | null;
}

async function getNotInterestedAccounts(): Promise<NotInterestedAccount[]> {
  try {
    const res = await apiCall<any>('/api/not_interested/accounts', { requiresAuth: true });
    return Array.isArray(res?.items) ? res.items : [];
  } catch {
    return [];
  }
}

/**
 * Settings > Privacy > Muted, blocked and not interested: the people whose
 * posts you see fewer of after "Not interested" (picked "Fewer from @name",
 * or two of their posts). "Show again" brings their posts back to your feeds.
 */
export function NotInterestedAccountsSection() {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const { isAuthenticated } = useAuth();
  const [busy, setBusy] = useState<string | null>(null);

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['not-interested-accounts'],
    queryFn: getNotInterestedAccounts,
    enabled: isAuthenticated,
    staleTime: 60_000,
  });
  if (!isAuthenticated) return null;
  const items = data ?? [];

  const showAgain = async (user: NotInterestedAccount) => {
    setBusy(user.address);
    try {
      const res = await apiCall<any>('/api/not_interested/accounts/remove', {
        method: 'POST',
        body: { address: user.address },
        requiresAuth: true,
      });
      if (res?.result === false) throw new Error(res?.error);
      queryClient.setQueryData<NotInterestedAccount[]>(['not-interested-accounts'], (old) => (old ?? []).filter((u) => u.address !== user.address));
      for (const group of ['unified-feed', 'dehub-feed']) void queryClient.invalidateQueries({ queryKey: [group] });
    } catch {
      toast.error(t('common.tryAgain', 'Try again'));
    } finally {
      setBusy(null);
    }
  };

  return (
    <div>
      <h3 className={SETTINGS_HEADING_CLASS}>
        <EyeOff className="size-4" />
        {t('hiddenAccounts.notInterested', 'Not interested')}
      </h3>
      <p className="mb-3 text-sm text-zinc-500">
        {t('hiddenAccounts.notInterestedHint', 'You see fewer posts from these people. They are never told.')}
      </p>
      {isLoading ? null : isError && !data ? (
        <LoadFailed onRetry={refetch} />
      ) : items.length === 0 ? (
        <p className="py-2 text-sm text-zinc-500">{t('hiddenAccounts.notInterestedEmpty', 'Nobody here yet.')}</p>
      ) : (
        <div className="divide-y divide-white/10">
          {items.map((user) => {
            const picture = user.avatarImageUrl ? buildAvatarUrl(user.address, user.avatarImageUrl, 80) : undefined;
            return (
              <div
                key={user.address}
                className="flex items-center justify-between gap-3 py-3"
              >
                <div className="flex min-w-0 items-center gap-3">
                  <ProfileFaceLink person={user} name={personName(user)}>
                    <Avatar className="size-9">
                      <AvatarImage src={picture} />
                      <AvatarFallback className="bg-zinc-700 text-xs text-white">
                        {(user.username || user.address)?.[0]?.toUpperCase() || '?'}
                      </AvatarFallback>
                    </Avatar>
                  </ProfileFaceLink>
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-white">{personName(user)}</p>
                    {user.username && <p className="truncate text-xs text-zinc-500">@{user.username.replace('@', '')}</p>}
                  </div>
                </div>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className={cn(SETTINGS_CONTROL_CLASS, 'shrink-0')}
                  onClick={() => showAgain(user)}
                  loading={busy === user.address}
                >{t('hiddenAccounts.showAgain', 'Show again')}</Button>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
