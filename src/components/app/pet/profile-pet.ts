import { useQuery } from '@tanstack/react-query';
import { apiCall } from '@/lib/api/dehub/core';
import type { StreamPet } from '@/lib/api/dehub/stream-pet';
import { lazyWithRetry } from '@/lib/lazy-with-retry';

export const ProfilePetCard = lazyWithRetry(() => import('./ProfilePetCard'));

export const creatorPetKey = (address?: string | null) => ['creator-pet', (address || '').toLowerCase()];

/**
 * The pet on someone's profile. Few people have one, so its code comes only
 * with a pet, and the answer waits for it: the card can then be drawn at once.
 */
export const useCreatorPet = (address?: string | null) => useQuery(creatorPetQuery(address));

export function creatorPetQuery(address?: string | null) {
  return {
    queryKey: creatorPetKey(address),
    queryFn: async (): Promise<StreamPet | null> => {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const answer = await apiCall<any>(`/api/live-overlay/creator/${encodeURIComponent(address!)}/pet`);
      const raw = (answer?.result ?? answer)?.pet;
      if (!raw) return null;
      const [{ parsePet }] = await Promise.all([import('@/lib/api/dehub/stream-pet'), ProfilePetCard.preload().catch(() => {})]);
      return parsePet(raw);
    },
    enabled: !!address,
    staleTime: 60_000,
    retry: false,
  };
}
