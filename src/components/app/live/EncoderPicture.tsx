import { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useHostTipSpeech } from '@/hooks/use-host-tip-speech';
import { getIngestStatus } from '@/lib/api/dehub/livestream';
import type { LiveStream } from '@/types/feed.types';
import { LiveDot } from './LiveDot';
import { useDuoPlayer } from './duo/use-duo-player';
import { HostGiftEffects } from './HostGiftEffects';
import { LiveBufferRing } from './LiveBufferRing';
import { LiveReactionFlow } from './LiveReactionFlow';

const WAITING_POLL_MS = 4_000;
const ON_AIR_POLL_MS = 15_000;

/** Whether the encoder's video is reaching us. An unanswered check keeps the last answer. */
function useEncoderOnAir(streamId: string): boolean {
  const [onAir, setOnAir] = useState(false);
  useEffect(() => {
    let gone = false;
    let timer: ReturnType<typeof setTimeout>;
    let active = false;
    const read = async () => {
      const status = await getIngestStatus(streamId);
      if (gone) return;
      if (status) {
        active = !!status.isActive;
        setOnAir(active);
      }
      timer = setTimeout(read, active ? ON_AIR_POLL_MS : WAITING_POLL_MS);
    };
    void read();
    return () => { gone = true; clearTimeout(timer); };
  }, [streamId]);
  return onAir;
}

/** Always silent: the streamer hears their own encoder already. */
function OwnVideo({ streamId, url }: { streamId: string; url: string }) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const stream = useMemo(() => ({ streamId, playbackUrl: url }) as LiveStream, [streamId, url]);
  const player = useDuoPlayer(stream, videoRef, { onEnded: () => undefined, onSoundRefused: () => undefined });
  return (
    <>
      <video ref={videoRef} playsInline muted className="absolute inset-0 h-full w-full object-contain" />
      <span className="absolute inset-0 grid place-items-center">
        <LiveBufferRing show={player.waiting && !player.paused} size={48} />
      </span>
      {player.hasPicture && (
        <span className="absolute left-3 top-3 grid h-5 place-items-center"><LiveDot /></span>
      )}
    </>
  );
}

/** The streamer's own live on the OBS screen, with the room's tips and hearts playing on it. */
export default function EncoderPicture({ streamId, hlsUrl, onAirChange }: { streamId: string; hlsUrl?: string; onAirChange?: (onAir: boolean) => void }) {
  const { t } = useTranslation();
  const overlay = useHostTipSpeech(streamId, true);
  const onAir = useEncoderOnAir(streamId);
  useEffect(() => { onAirChange?.(onAir); }, [onAir, onAirChange]);
  return (
    <div data-encoder-picture data-on-media data-keep-dark className="relative aspect-video w-full overflow-hidden rounded-xl bg-black">
      {onAir && hlsUrl ? <OwnVideo streamId={streamId} url={hlsUrl} /> : (
        <p role="status" className="absolute inset-0 grid place-items-center px-3 text-center text-sm text-white">
          {t('copy.510db6ad26be', { defaultValue: 'Waiting for live video' })}
        </p>
      )}
      <div className="pointer-events-none absolute inset-0 z-10 overflow-hidden">
        <LiveReactionFlow streamId={streamId} enabled bottom={12} />
        {!overlay?.controls?.alertsPaused && <HostGiftEffects streamId={streamId} lift="1rem" />}
      </div>
    </div>
  );
}
