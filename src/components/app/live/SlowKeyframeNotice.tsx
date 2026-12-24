import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Timer } from 'lucide-react';
import { getIngestStatus } from '@/lib/api/dehub/livestream';

/** Over this (seconds) the encoder is spacing keyframes too far apart. */
export const SLOW_KEYFRAME_WARN_SEC = 2.5;

/** How often the streaming screen asks again while it is open. */
const POLL_MS = 15_000;

/**
 * Shown on the encoder (OBS) screen while the stream is on air, only when the
 * encoder sends keyframes more than 2 s apart. Viewers can only start on a
 * keyframe, so this is the single setting that decides how fast the live
 * opens for them. Our own Go Live always sends one every 2 s and never sees it.
 */
export function SlowKeyframeNotice({ streamId }: { streamId?: string | null }) {
  const { t } = useTranslation();
  const [gap, setGap] = useState<number | null>(null);

  useEffect(() => {
    if (!streamId) return;
    let alive = true;
    const read = async () => {
      const status = await getIngestStatus(streamId);
      if (!alive) return;
      const sec = status?.isActive ? Number(status.keyframeSec) : NaN;
      setGap(Number.isFinite(sec) ? sec : null);
    };
    void read();
    const timer = window.setInterval(read, POLL_MS);
    return () => {
      alive = false;
      window.clearInterval(timer);
    };
  }, [streamId]);

  if (gap == null || gap <= SLOW_KEYFRAME_WARN_SEC) return null;
  const secs = Math.max(3, Math.round(gap));
  return (
    <div role="status" data-testid="slow-keyframe-notice" className="flex gap-3 rounded-xl border border-white/15 bg-white/[0.06] p-3">
      <Timer className="mt-0.5 h-4 w-4 shrink-0 text-white" aria-hidden />
      <div className="min-w-0 space-y-1">
        <p className="text-sm font-semibold leading-5 text-white">
          {t('goLive.slowKeyframesTitle', { secs, defaultValue: 'Viewers wait about {{secs}} s for your picture' })}
        </p>
        <p className="text-xs leading-5 text-zinc-300">
          {t('goLive.slowKeyframesBody', {
            secs,
            defaultValue:
              'Your encoder sends a keyframe only every {{secs}} seconds, and viewers can only start on one. In OBS: Settings → Output → Output Mode Advanced → Keyframe Interval 2 (B-frames 0 if you see it), then restart the stream.',
          })}
        </p>
      </div>
    </div>
  );
}
