/**
 * Streaming from OBS and the live's window is closed: the way back to it, on
 * every page, until the live ends. Mounted by AppLayout only while one is on.
 */
import { lazy, Suspense, useEffect, useState, type ComponentProps } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { useAuth } from '@/contexts/AuthContext';
import { getLiveStream, getStreamKey } from '@/lib/api/dehub/livestream';
import { clearEncoderLive, encoderWindowOpen, isEncoderWindowOpen, readEncoderLive, watchEncoderLive } from '@/lib/encoder-live';
import { LiveDot } from './LiveDot';

const GoLiveModal = lazy(() => import('@/components/app/modals/GoLiveModal').then((m) => ({ default: m.GoLiveModal })));
type Handoff = NonNullable<ComponentProps<typeof GoLiveModal>['initialStream']>;

const CHECK_MS = 60_000;

export default function EncoderLiveHost() {
  const { t } = useTranslation();
  const { walletAddress } = useAuth();
  const [live, setLive] = useState(() => readEncoderLive());
  const [covered, setCovered] = useState(isEncoderWindowOpen);
  const [handoff, setHandoff] = useState<Handoff | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const read = () => { setLive(readEncoderLive()); setCovered(isEncoderWindowOpen()); };
    read();
    return watchEncoderLive(read);
  }, []);

  // OBS was stopped, or it was ended from the post: nothing to go back to.
  const streamId = live?.streamId;
  useEffect(() => {
    if (!streamId) return;
    let gone = false;
    const check = () => {
      if (document.hidden) return;
      getLiveStream(streamId).then(({ result }) => {
        const { status, settings } = result as unknown as { status?: string; settings?: { status?: string } };
        if (!gone && (String(status).toUpperCase() === 'ENDED' || settings?.status === 'ended')) clearEncoderLive(streamId);
      }).catch(() => undefined);
    };
    check();
    const timer = window.setInterval(check, CHECK_MS);
    return () => { gone = true; window.clearInterval(timer); };
  }, [streamId]);

  useEffect(() => (handoff ? encoderWindowOpen() : undefined), [handoff]);

  const open = async () => {
    if (!live || busy) return;
    setBusy(true);
    try {
      const [{ result }, started] = await Promise.all([
        getStreamKey(live.streamId),
        getLiveStream(live.streamId).then(({ result }) => Date.parse(String((result as unknown as { startedAt?: string }).startedAt)) || undefined, () => undefined),
      ]);
      setHandoff({ ...live, streamKey: result.streamKey, ingestUrl: result.ingestUrl, playbackUrl: '', encoder: { isPrivate: !!live.isPrivate, startedAt: started } });
    } catch {
      toast.error(t('goLive.connectionFailed'));
    } finally {
      setBusy(false);
    }
  };

  const mine = !!live && live.address === walletAddress?.toLowerCase();
  return (
    <>
      {mine && !covered && !handoff && (
        <button
          type="button"
          data-on-media
          data-encoder-live
          onClick={() => void open()}
          disabled={busy}
          className="fixed bottom-[calc(5.5rem+env(safe-area-inset-bottom))] left-1/2 z-[120] flex h-10 -translate-x-1/2 items-center gap-2 rounded-[10px] bg-black/75 px-3 text-[13px] font-semibold text-white ring-1 ring-white/15 backdrop-blur-xl transition-transform active:scale-[0.97] md:bottom-4"
        >
          <LiveDot className="size-2" />
          {t('arcade.goLive.showStream', { defaultValue: 'Show stream' })}
        </button>
      )}
      {handoff && (
        <Suspense fallback={null}>
          <GoLiveModal isOpen onClose={() => setHandoff(null)} initialStream={handoff} />
        </Suspense>
      )}
    </>
  );
}
