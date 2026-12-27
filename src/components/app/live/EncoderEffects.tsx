import { useHostTipSpeech } from '@/hooks/use-host-tip-speech';
import { HostGiftEffects } from './HostGiftEffects';
import { LiveReactionFlow } from './LiveReactionFlow';

export default function EncoderEffects({ streamId }: { streamId: string }) {
  const overlay = useHostTipSpeech(streamId, true);
  return (
    <div className="pointer-events-none absolute inset-0 z-10 overflow-hidden">
      <LiveReactionFlow streamId={streamId} enabled bottom={60} />
      {!overlay?.controls?.alertsPaused && <HostGiftEffects streamId={streamId} lift="4rem" />}
    </div>
  );
}
