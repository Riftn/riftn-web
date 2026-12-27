import { useImperativeHandle, useState, type MouseEvent, type PointerEvent, type Ref } from 'react';
import { createPortal } from 'react-dom';
import { useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import More from '@/components/ui/cut-icons/more';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { KeepMenuItems, ReminderItems } from '@/components/app/notifications/NotificationKeepControls';
import { useAuth } from '@/contexts/AuthContext';
import { overlayRoot } from '@/lib/overlay-root';
import type { KeepTarget, NotificationKeepActions } from '@/hooks/use-notification-keeps';
import {
  mutedAccountsKey,
  notificationMuteKey,
  setNotificationMutedAccount,
  setNotificationTypeEnabled,
} from '@/lib/notification-mute';

export type OpenOptionsAt = ((x: number, y: number) => void) | null;

/**
 * The options of a notification row: keep it for later or be reminded of it,
 * mute this kind of notification, mute notifications from this person, or (on
 * a reply) mute the reply thread. Opened by its ⋯, or through `openAt` by a
 * right click or a long press anywhere on the row.
 * Everything muted here is listed in Settings > Notifications to undo.
 */
export function NotificationMuteMenu({ type, actorAddress, actorName, onThread, keepTarget, keepActions, onSelect, openAt }: {
  type: string;
  actorAddress?: string | null;
  actorName?: string | null;
  onThread?: () => void;
  keepTarget?: KeepTarget;
  /** Absent where a row can't be put aside. */
  keepActions?: NotificationKeepActions;
  /** Start picking several, with this one picked. */
  onSelect?: () => void;
  /** Set to what opens the options at a point on screen, or null when there are none. */
  openAt?: Ref<OpenOptionsAt>;
}) {
  const [open, setOpen] = useState(false);
  const [point, setPoint] = useState<{ x: number; y: number } | null>(null);
  const [pointOpen, setPointOpen] = useState(false);
  const [pickingTime, setPickingTime] = useState(false);
  const { t } = useTranslation();
  const { walletAddress } = useAuth();
  const queryClient = useQueryClient();
  const key = notificationMuteKey(type);
  const canMuteActor = !!actorAddress && /^0x[0-9a-f]{40}$/i.test(actorAddress) &&
    actorAddress.toLowerCase() !== walletAddress?.toLowerCase();
  const canMute = !!key || canMuteActor || !!onThread;
  const canKeep = !!keepTarget && !!keepActions;
  const available = !!walletAddress && (canMute || canKeep);
  useImperativeHandle(openAt, () => (available ? (x, y) => {
    setPickingTime(false);
    setOpen(false);
    setPoint({ x, y });
    setPointOpen(true);
  } : null) as OpenOptionsAt, [available]);
  if (!available) return null;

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

  const items = (
    <>
      {canKeep && (pickingTime
        ? <ReminderItems target={keepTarget} actions={keepActions} onDone={() => { setOpen(false); setPointOpen(false); }} />
        : <KeepMenuItems target={keepTarget} actions={keepActions} onRemind={() => setPickingTime(true)} />)}
      {canKeep && canMute && !pickingTime && <DropdownMenuSeparator />}
      {!pickingTime && key && (
        <DropdownMenuItem onSelect={() => void muteType(false)}>
          {t('notifications.muteTypeAction', { type: typeLabel, defaultValue: 'Mute {{type}} notifications' })}
        </DropdownMenuItem>
      )}
      {!pickingTime && canMuteActor && (
        <DropdownMenuItem onSelect={() => void muteActor(true)}>
          {t('notifications.muteActorAction', { name, defaultValue: 'Mute notifications from {{name}}' })}
        </DropdownMenuItem>
      )}
      {!pickingTime && onThread && (
        <DropdownMenuItem onSelect={onThread}>
          {t('notifications.threadSettings', 'Thread notifications')}
        </DropdownMenuItem>
      )}
      {!pickingTime && onSelect && (
        <DropdownMenuItem data-notification-select onSelect={onSelect}>{t('notifications.select', 'Select')}</DropdownMenuItem>
      )}
    </>
  );
  // The menu's events still reach the row through React; it must not take
  // them as a tap, a hold or a right click of its own.
  const contentProps = {
    className: 'min-w-[230px]',
    onClick: (event: MouseEvent) => event.stopPropagation(),
    onPointerDown: (event: PointerEvent) => event.stopPropagation(),
    onContextMenu: (event: MouseEvent) => { event.preventDefault(); event.stopPropagation(); },
  };

  return (
    <>
      <DropdownMenu modal={false} open={open} onOpenChange={(next) => { setOpen(next); if (next) setPickingTime(false); }}>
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
        <DropdownMenuContent align="end" {...contentProps}>{items}</DropdownMenuContent>
      </DropdownMenu>
      {point && (
        <DropdownMenu key={`${point.x},${point.y}`} modal={false} open={pointOpen} onOpenChange={setPointOpen}>
          {createPortal(
            <DropdownMenuTrigger asChild>
              <span aria-hidden="true" tabIndex={-1} className="pointer-events-none fixed size-0" style={{ left: point.x, top: point.y }} />
            </DropdownMenuTrigger>,
            overlayRoot() ?? document.body,
          )}
          {/* Below the pointer, never under it: letting go must not pick an item. */}
          <DropdownMenuContent side="bottom" sideOffset={4} align="start" collisionPadding={8} {...contentProps}>{items}</DropdownMenuContent>
        </DropdownMenu>
      )}
    </>
  );
}
