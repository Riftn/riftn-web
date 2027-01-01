import { useTranslation } from 'react-i18next';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { DoorOpen } from 'lucide-react';
import { toast } from 'sonner';
import { Switch } from '@/components/ui/switch';
import { useAuth } from '@/contexts/AuthContext';
import { getEntrance, isMissing, setEntrance } from '@/lib/api/dehub/overlay-packs';
import { SettingsRow } from './SettingsRow';

/**
 * Settings > Privacy: whether a stream may greet this person by name when they
 * come in. Off until they turn it on, and kept by the server, because it is the
 * server that tells the room. Hidden on a server that has no such thing.
 */
export function LiveEntranceSetting() {
  const { t } = useTranslation();
  const { walletAddress } = useAuth();
  const queryClient = useQueryClient();
  const key = ['live-entrance', walletAddress ?? ''];
  const { data, isSuccess } = useQuery({ queryKey: key, queryFn: getEntrance, enabled: !!walletAddress, staleTime: 5 * 60_000, retry: (n, err) => !isMissing(err) && n < 2 });
  const save = useMutation({
    mutationFn: setEntrance,
    onSuccess: (show) => queryClient.setQueryData(key, show),
    onError: () => toast.error(t('settings.failedUpdateProfile')),
  });
  if (!isSuccess) return null;
  return (
    <div data-setting-anchor="live-entrance">
      <SettingsRow
        icon={<DoorOpen />}
        title={t('liveOverlay.fx.announceMe')}
        htmlFor="settings-live-entrance"
        info={<p>{t('liveOverlay.fx.announceMeInfo')}</p>}
        action={<Switch id="settings-live-entrance" checked={save.isPending ? save.variables : data} disabled={save.isPending} onCheckedChange={(next) => save.mutate(next)} />}
      />
    </div>
  );
}
