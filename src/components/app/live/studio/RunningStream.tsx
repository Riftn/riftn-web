/**
 * The creator's live that is on air, with End stream. OBS and consoles have no
 * Riftn controls of their own, so this page is where such a live is ended.
 */
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { PageSection } from '@/components/app/page-kit/PageKit';
import { EndStreamConfirmDialog } from '@/components/app/modals/EndStreamConfirmDialog';
import { endLiveStream } from '@/lib/api/dehub/livestream';
import { getRunningStream } from '@/lib/api/dehub/stream-recap';
import { clearEncoderLive } from '@/lib/encoder-live';
import { getAuthToken } from '@/lib/api/dehub/core';
import { supabase } from '@/integrations/supabase/client';

export function RunningStream({ address }: { address: string | null | undefined }) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const [confirming, setConfirming] = useState(false);
  const [ending, setEnding] = useState(false);
  const queryKey = ['running-stream', address];
  const { data: live } = useQuery({
    queryKey,
    queryFn: () => getRunningStream(address!),
    enabled: !!address,
    refetchInterval: 20_000,
  });
  if (!live) return null;

  const end = async () => {
    setConfirming(false);
    setEnding(true);
    try {
      await endLiveStream(live.id);
      clearEncoderLive(live.id);
      // The live row that keeps the post showing as live for viewers.
      const token = getAuthToken();
      if (live.tokenId && token && address) {
        void supabase.functions.invoke('end-stream-session', {
          body: { tokenId: String(live.tokenId) },
          headers: { 'x-wallet-address': address.toLowerCase(), 'x-dehub-token': token },
        }).catch(() => undefined);
      }
      queryClient.setQueryData(queryKey, null);
    } catch {
      toast.error(t('copy.567c78188a0c', { defaultValue: "Couldn't end stream" }));
    } finally {
      setEnding(false);
    }
  };

  return (
    <>
      <PageSection
        title={t('goLive.youAreLive')}
        action={<Button size="sm" variant="destructive" loading={ending} onClick={() => setConfirming(true)}>{t('goLive.endStream')}</Button>}
      />
      <EndStreamConfirmDialog open={confirming} onOpenChange={setConfirming} onConfirm={() => void end()} />
    </>
  );
}
