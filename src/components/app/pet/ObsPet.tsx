/**
 * The creator's pet in their OBS page, bottom-right of the scene. Only when they
 * switched "Show in OBS" on; their control room tells the page the moment it changes.
 */
import { useEffect } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { getObsPet, watchObsPet, type StreamPet } from '@/lib/api/dehub/stream-pet';
import { PetOnAir } from './PetOnAir';
import { usePetMoments } from './pet-moments';

/** The pet's share of the scene's short side, and the size its bubble is drawn for. */
const SHARE = 0.14;
const BASE = 64;

export default function ObsPet({ token, width, height }: { token: string; width: number; height: number }) {
  const qc = useQueryClient();
  const { data: pet } = useQuery<StreamPet | null>({
    queryKey: ['obs-pet', token],
    queryFn: () => getObsPet(token),
    refetchInterval: 5 * 60_000,
    refetchOnWindowFocus: false,
    retry: false,
  });
  const { queue, push } = usePetMoments();
  useEffect(() => {
    const sub = watchObsPet(token, (update) => {
      qc.setQueryData(['obs-pet', token], update.pet);
      if (update.pet) push(update);
    });
    return () => sub.leave();
  }, [token, qc, push]);

  if (!pet) return null;
  const scale = (Math.min(width, height) * SHARE) / BASE;
  return (
    <div
      data-obs-pet
      data-stream-pet-corner
      style={{ position: 'fixed', right: '2.5%', bottom: '3%', transform: `scale(${scale})`, transformOrigin: '100% 100%', zIndex: 5 }}
    >
      <PetOnAir pet={pet} queue={queue} size={BASE} />
    </div>
  );
}
