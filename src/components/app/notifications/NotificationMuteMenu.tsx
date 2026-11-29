import { useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import More from '@/components/ui/cut-icons/more';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { useAuth } from '@/contexts/AuthContext';
import {
  mutedAccountsKey,
  notificationMuteKey,
  setNotificationMutedAccount,
  setNotificationTypeEnabled,
} from '@/lib/notification-mute';

/**
 * The ⋯ on a notification row: mute this kind of notification, mute
 * notifications from this person, or (on a reply) mute the reply thread.
 * Everything muted here is listed in Settings > Notifications to undo.
 */
export function NotificationMuteMenu({ type, actorAddress, actorName, onThread }: {
  type: string;
  actorAddress?: string | null;
  actorName?: string | null;
  onThread?: () => void;
}) {
  const { t } = useTranslation();
  const { walletAddress } = useAuth();
  const queryClient = useQueryClient();
  const key = notificationMuteKey(type);
  const canMuteActor = !!actorAddress && /^0x[0-9a-f]{40}$/i.test(actorAddress) &&
    actorAddress.toLowerCase() !== walletAddress?.toLowerCase();
  if (!walletAddress || (!key && !canMuteActor && !onThread)) return null;

  const prefsKey = ['account-notification-preferences', walletAddress.toLowerCase()];
  const typeLabel = key ? t(`notifications.muteType.${key}`) : '';
  const name = actorName ? `@${actorName.replace(/^@/, '')}` : t('notifications.muteThisAccount', 'this account');

  const muteType = async (enabled: boolean) => {
    if (!key) return;
    try {
      await setNotificationTypeEnabled(key, enabled);
      void queryClient.invalidateQueries({ queryKey: prefsKey });
      if (!enabled) {
        toast(t('notifications.mutedTypeToast', { type: typeLabel, defaultValue: 'Muted {{type}} notifications' }), {
          action: { label: t('common.undo', 'Undo'), onClick: () => void muteType(true) },
        });
      }
    } catch {
      toast.error(t('notifications.muteFailed', 'Couldn’t save that. Try again.'));
    }
  };

  const muteActor = async (muted: boolean) => {
    if (!actorAddress) return;
    try {
      await setNotificationMutedAccount(actorAddress, muted);
      void queryClient.invalidateQueries({ queryKey: mutedAccountsKey(walletAddress) });
      if (muted) {
        toast(t('notifications.mutedActorToast', { name, defaultValue: 'Muted notifications from {{name}}' }), {
          action: { label: t('common.undo', 'Undo'), onClick: () => void muteActor(false) },
        });
      }
    } catch {
      toast.error(t('notifications.muteFailed', 'Couldn’t save that. Try again.'));
    }
  };

  return (
    <DropdownMenu modal={false}>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          data-notification-mute-menu
          onPointerDown={(event) => event.stopPropagation()}
          onClick={(event) => event.stopPropagation()}
          className="ml-1 inline-flex size-6 items-center justify-center rounded-full align-middle text-zinc-500 transition-colors hover:bg-white/10 hover:text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-ring"
          aria-label={t('notifications.moreOptions', 'Notification options')}
        >
          <More className="size-4" />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" onClick={(event) => event.stopPropagation()} className="min-w-[230px]">
        {key && (
          <DropdownMenuItem onSelect={() => void muteType(false)}>
            {t('notifications.muteTypeAction', { type: typeLabel, defaultValue: 'Mute {{type}} notifications' })}
          </DropdownMenuItem>
        )}
        {canMuteActor && (
          <DropdownMenuItem onSelect={() => void muteActor(true)}>
            {t('notifications.muteActorAction', { name, defaultValue: 'Mute notifications from {{name}}' })}
          </DropdownMenuItem>
        )}
        {onThread && (
          <DropdownMenuItem onSelect={onThread}>
            {t('notifications.threadSettings', 'Thread notifications')}
          </DropdownMenuItem>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
