import { useStreamOverlay } from '@/hooks/use-stream-overlay';
import { HostGiftEffects } from './HostGiftEffects';
import { LiveReactionFlow } from './LiveReactionFlow';

export default function EncoderEffects({ streamId }: { streamId: string }) {
  const { data: overlay } = useStreamOverlay(streamId, true);
  return (
    <div className="pointer-events-none absolute inset-0 z-10 overflow-hidden">
      <LiveReactionFlow streamId={streamId} enabled bottom={60} />
      {!overlay?.controls?.alertsPaused && <HostGiftEffects streamId={streamId} lift="4rem" />}
    </div>
  );
}
