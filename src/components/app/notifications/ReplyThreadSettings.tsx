import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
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
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: queryKey.slice(0, 2) });
      onClose();
    },
  });
  const muted = status.data?.muted;

  return (
    <Dialog open={!!walletAddress} onOpenChange={(open) => { if (!open && !update.isPending) onClose(); }}>
      <DialogContent onClick={(event) => event.stopPropagation()} hideCloseButton={update.isPending}>
        <DialogHeader>
          <DialogTitle>{t('notifications.threadSettings', 'Thread notifications')}</DialogTitle>
          <DialogDescription>
            {t('notifications.threadSettingsDescription', 'Mute new reply notifications from this comment thread.')}
          </DialogDescription>
        </DialogHeader>
        {status.isFetching && <p role="status" className="text-sm text-muted-foreground">{t('common.loading', 'Loading…')}</p>}
        {(status.isError || update.isError) && (
          <p role="alert" className="text-sm text-foreground">
            {t('notifications.threadSettingsError', 'Couldn’t update thread notifications. Try again.')}
          </p>
        )}
        <DialogFooter>
          <Button variant="secondary" onClick={onClose} disabled={update.isPending}>{t('common.cancel', 'Cancel')}</Button>
          {status.isError ? (
            <Button onClick={() => void status.refetch()}>{t('common.retry', 'Retry')}</Button>
          ) : muted !== undefined && (
            <Button disabled={status.isFetching || update.isPending} onClick={() => update.mutate(!muted)}>
              {muted ? t('notifications.unmuteThread', 'Unmute replies') : t('notifications.muteThread', 'Mute replies')}
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
