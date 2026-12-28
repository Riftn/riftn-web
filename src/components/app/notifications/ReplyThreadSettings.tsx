import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Switch } from '@/components/ui/switch';
import { useAuth } from '@/contexts/AuthContext';
import { apiCall } from '@/lib/api/dehub/core';

export function ReplyThreadSettings({ tokenId, commentId, onClose }: {
  tokenId: number | string;
  commentId: number | string;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const { walletAddress } = useAuth();
  const queryClient = useQueryClient();
  const path = `/api/notification/reply-thread/${Number(tokenId)}/${Number(commentId)}`;
  const queryKey = ['reply-thread-settings', walletAddress?.toLowerCase(), path];
  const status = useQuery({
    queryKey,
    enabled: !!walletAddress,
    queryFn: () => apiCall<{ muted: boolean }>(path, { requiresAuth: true }),
    retry: false,
  });
  const update = useMutation({
    mutationFn: (muted: boolean) => apiCall<{ muted: boolean }>(path, {
      method: 'PATCH', requiresAuth: true, body: { muted },
    }),
    onSuccess: (_, muted) => {
      queryClient.setQueryData(queryKey, { muted });
      void queryClient.invalidateQueries({ queryKey: queryKey.slice(0, 2) });
    },
  });
  // The switch moves with the tap; the server's answer settles it.
  const muted = update.isPending ? update.variables : status.data?.muted;

  return (
    <Dialog open={!!walletAddress} onOpenChange={(open) => { if (!open && !update.isPending) onClose(); }}>
      <DialogContent className="sm:max-w-xs" onClick={(event) => event.stopPropagation()} hideCloseButton={update.isPending}>
        <DialogHeader>
          <DialogTitle className="text-base">{t('notifications.title')}</DialogTitle>
          <DialogDescription className="sr-only">
            {t('notifications.threadSettingsDescription', 'Mute new reply notifications from this comment thread.')}
          </DialogDescription>
        </DialogHeader>
        <div className="flex min-h-8 items-center justify-between gap-4 text-sm text-foreground">
          <span>{t('notifications.muteThread', 'Mute replies')}</span>
          {status.isLoadingError ? (
            <Button size="sm" variant="secondary" disabled={status.isFetching} onClick={() => void status.refetch()}>{t('common.retry', 'Retry')}</Button>
          ) : muted === undefined ? (
            <span role="status" aria-label={t('common.loading', 'Loading…')} className="theme-skeleton h-6 w-11 rounded-full" />
          ) : (
            <Switch
              checked={muted}
              disabled={update.isPending}
              onCheckedChange={(next) => update.mutate(next)}
              aria-label={t('notifications.muteThread', 'Mute replies')}
            />
          )}
        </div>
        {(status.isLoadingError || update.isError) && (
          <p role="alert" className="text-sm text-muted-foreground">
            {t('notifications.threadSettingsError', 'Couldn’t update thread notifications. Try again.')}
          </p>
        )}
      </DialogContent>
    </Dialog>
  );
}
