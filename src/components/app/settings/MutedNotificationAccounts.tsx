import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import BellOff from '@/components/ui/cut-icons/mute';
import { useAuth } from '@/contexts/AuthContext';
import { buildAvatarUrl } from '@/lib/media-url';
import {
  listNotificationMutedAccounts,
  mutedAccountsKey,
  setNotificationMutedAccount,
  type NotificationMutedAccount,
} from '@/lib/notification-mute';
import { SETTINGS_HEADING_CLASS } from './SettingsRow';
import { personName, personHandle } from '@/lib/person-name';
import { LoadFailed } from '@/components/app/LoadFailed';

/**
 * Settings > Notifications > Muted accounts: everyone muted with "Mute
 * notifications from @name" on a notification, each with Unmute. Their posts
 * were never hidden; only their notifications.
 */
export function MutedNotificationAccounts() {
  const { t } = useTranslation();
  const { isAuthenticated, walletAddress } = useAuth();
  const queryClient = useQueryClient();
  const key = mutedAccountsKey(walletAddress);
  const { data, isLoading, isLoadingError, refetch } = useQuery({
    queryKey: key,
    queryFn: listNotificationMutedAccounts,
    enabled: isAuthenticated && !!walletAddress,
    staleTime: 60_000,
  });
  const unmute = useMutation({
    mutationFn: (address: string) => setNotificationMutedAccount(address, false),
    onMutate: async (address) => {
      await queryClient.cancelQueries({ queryKey: key });
      const prev = queryClient.getQueryData<NotificationMutedAccount[]>(key);
      queryClient.setQueryData<NotificationMutedAccount[]>(key, (old) => (old ?? []).filter(a => a.address !== address));
      return { prev };
    },
    onError: (_e, _a, ctx) => {
      if (ctx?.prev) queryClient.setQueryData(key, ctx.prev);
      toast.error(t('notifications.muteFailed', 'Couldn’t save that. Try again.'));
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: key }),
  });
  if (!isAuthenticated) return null;
  const items = data ?? [];

  return (
    <div data-setting-anchor="muted-notification-accounts">
      <h3 className={SETTINGS_HEADING_CLASS}>
        <BellOff className="size-4" />
        {t('notifications.mutedAccounts', 'Muted accounts')}
      </h3>
      <p className="mb-3 text-sm text-zinc-500">
        {t('notifications.mutedAccountsHint', 'Their posts still show. Mute someone from the ⋯ on any notification.')}
      </p>
      {isLoadingError && !data ? <LoadFailed onRetry={refetch} /> : !isLoading && items.length === 0 && (
        <p className="text-sm text-zinc-500">{t('notifications.mutedAccountsEmpty', 'Nobody muted.')}</p>
      )}
      <ul className="space-y-2">
        {items.map((a) => {
          const name = personHandle(a, personName(a));
          const picture = a.avatarImageUrl ? buildAvatarUrl(a.address, a.avatarImageUrl, 80) : undefined;
          return (
            <li key={a.address} className="flex items-center justify-between gap-3">
              <span className="flex min-w-0 items-center gap-3">
                {picture
                  ? <img src={picture} alt="" className="size-8 shrink-0 rounded-full object-cover" />
                  : <span className="size-8 shrink-0 rounded-full bg-white/10" aria-hidden="true" />}
                <span className="min-w-0 truncate text-sm text-white">{a.displayName || name}
                  {a.displayName && <span className="ml-1 text-zinc-500">{name}</span>}
                </span>
              </span>
              <button
                type="button"
                onClick={() => unmute.mutate(a.address)}
                className="shrink-0 rounded-lg border border-white/15 px-3 py-1 text-xs font-medium text-white transition-colors hover:bg-white/10"
              >
                {t('notifications.unmute', 'Unmute')}
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
