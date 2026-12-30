/**
 * After a refresh in the middle of a live: one tap puts the same live back on
 * air. The tap matters, because a browser only opens the screen picker and
 * lets sound run after one. Mounted by AppLayout only when a live was left.
 */
import { lazy, Suspense, useEffect, useState, type ComponentProps } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import {
  AlertDialog,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/contexts/AuthContext';
import { supabase } from '@/integrations/supabase/client';
import { getAuthToken } from '@/lib/api/dehub/core';
import { endLiveStream, getLiveStream, getStreamKey } from '@/lib/api/dehub/livestream';
import { clearLiveResume, readLiveResume, LIVE_RESUME_MS } from '@/lib/live-resume';
import { requestDisplayCapture } from '@/lib/livepeer/display-capture';
import { createLogger } from '@/lib/logger';

const GoLiveModal = lazy(() => import('@/components/app/modals/GoLiveModal').then((m) => ({ default: m.GoLiveModal })));
type Handoff = NonNullable<ComponentProps<typeof GoLiveModal>['initialStream']>;

const logger = createLogger('LiveResume');
/** Matches the Go Live sheet's own screen capture. */
const SCREEN: MediaTrackConstraints = { width: { ideal: 1920 }, height: { ideal: 1080 }, frameRate: { ideal: 30 } };

export default function LiveResumeHost() {
  const { t } = useTranslation();
  const { walletAddress } = useAuth();
  const [live] = useState(() => readLiveResume());
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [handoff, setHandoff] = useState<Handoff | null>(null);

  // Only ask while the server still holds this account's live open.
  useEffect(() => {
    if (!live || !walletAddress) return;
    let cancelled = false;
    getLiveStream(live.streamId)
      .then(({ result }) => {
        if (cancelled) return;
        const { status, settings } = result as unknown as { status?: string; settings?: { status?: string } };
        const open = ['LIVE', 'PAUSED'].includes(String(status).toUpperCase()) && settings?.status !== 'ended';
        if (open && result.address?.toLowerCase() === walletAddress.toLowerCase()) setAsking(true);
        else clearLiveResume();
      })
      .catch((error) => logger.warn('Could not check the live that was left', error));
    const late = window.setTimeout(() => setAsking(false), Math.max(0, live.leftAt + LIVE_RESUME_MS - Date.now()));
    return () => {
      cancelled = true;
      window.clearTimeout(late);
    };
  }, [live, walletAddress]);

  if (!live) return null;

  const resume = async () => {
    if (busy) return;
    setBusy(true);
    let screen: MediaStream | null = null;
    try {
      // First, while the tap still counts for the browser's picker.
      if (live.source === 'screen') {
        try {
          screen = await requestDisplayCapture(SCREEN);
        } catch {
          toast.error(t('goLive.screenShareCancelled'));
          return;
        }
      }
      const [{ result: key }, { result: stream }] = await Promise.all([getStreamKey(live.streamId), getLiveStream(live.streamId)]);
      if (!key.streamKey) throw new Error('no stream key');
      clearLiveResume();
      setHandoff({
        tokenId: live.tokenId,
        streamId: live.streamId,
        streamKey: key.streamKey,
        ingestUrl: key.ingestUrl,
        playbackUrl: '',
        playbackId: stream.playbackId,
        provider: stream.provider,
        whole: live.whole,
        devices: { camera: live.camera, mic: live.mic },
        resume: { screen, capture: live.source === 'capture', startedAt: live.startedAt },
      });
      setAsking(false);
    } catch (error) {
      screen?.getTracks().forEach((track) => track.stop());
      logger.warn('Could not continue the live', error);
      toast.error(t('goLive.connectionFailed'));
    } finally {
      setBusy(false);
    }
  };

  const end = () => {
    setAsking(false);
    clearLiveResume();
    void import('@/lib/api/dehub/stream-presence').then(({ endStreamNow }) => endStreamNow(live.streamId)).catch(() => undefined);
    endLiveStream(live.streamId).catch(() => undefined);
    const token = getAuthToken();
    if (!token || !walletAddress) return;
    supabase.functions
      .invoke('end-stream-session', {
        body: { tokenId: live.tokenId },
        headers: { 'x-wallet-address': walletAddress.toLowerCase(), 'x-dehub-token': token },
      })
      .catch(() => undefined);
  };

  return (
    <>
      <AlertDialog open={asking}>
        <AlertDialogContent className="z-[10000] border-white/10 bg-zinc-950/95 backdrop-blur-xl" data-live-resume>
          <AlertDialogHeader>
            <AlertDialogTitle className="text-white">{t('goLive.resumeTitle', { defaultValue: 'You are still live' })}</AlertDialogTitle>
            <AlertDialogDescription className="text-zinc-400">
              {live.source === 'screen'
                ? t('goLive.resumeScreenBody', { defaultValue: 'The page was refreshed. Continue and pick your screen again. Your viewers and chat are still there.' })
                : t('goLive.resumeBody', { defaultValue: 'The page was refreshed. Continue to go back on air. Your viewers and chat are still there.' })}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <Button variant="outline" onClick={end} disabled={busy}>{t('goLive.endStream')}</Button>
            <Button onClick={() => void resume()} disabled={busy}>{t('goLive.resumeCta', { defaultValue: 'Continue live' })}</Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
      {handoff && (
        <Suspense fallback={null}>
          <GoLiveModal isOpen onClose={() => setHandoff(null)} initialStream={handoff} />
        </Suspense>
      )}
    </>
  );
}
