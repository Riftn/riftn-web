/** Inside a private live: says so once, and closes it when the streamer takes this viewer out. */
import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { useMyPrivateLive } from './use-private-live';
import { takeLetIn } from './let-in';

export function PrivateLiveWatch({ streamId, hostName, onShownOut }: { streamId?: string; hostName: string; onShownOut: () => void }) {
  const { t } = useTranslation();
  const { data } = useMyPrivateLive(streamId, true);
  const out = !!data && data.status !== 'accepted' && data.status !== 'host';

  useEffect(() => {
    if (takeLetIn(streamId)) toast.success(t('privateLive.letIn', { defaultValue: '{{name}} let you in', name: hostName }));
  }, [streamId, hostName, t]);

  useEffect(() => {
    if (!out) return;
    onShownOut();
    const timer = window.setInterval(onShownOut, 3_000);
    return () => window.clearInterval(timer);
  }, [out, onShownOut]);

  return null;
}
