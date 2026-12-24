import { ArrowRight } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { useJackpotCopy, useJackpotStatus } from '@/lib/jackpot';

/** The key under the jackpot in the Stories viewer: enter while you can, look once you are in or it is drawn. */
export function JackpotControl({ onPress, fallback }: { onPress: () => void; fallback: string }) {
  const { tx } = useJackpotCopy();
  const { isAuthenticated } = useAuth();
  const { data } = useJackpotStatus(isAuthenticated);
  const open = data?.status === 'open' && Date.parse(data.drawAt) > Date.now() + data.offset && !data.you?.entered && !data.you?.reason;
  return (
    <button type="button" data-sv-cta data-sv-jackpot-cta onClick={onPress}>
      {open ? tx('enter') : data?.you?.entered && data.status === 'open' ? `${tx('youreIn')} · ${fallback}` : fallback}
      <ArrowRight aria-hidden />
    </button>
  );
}
