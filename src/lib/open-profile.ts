import type { QueryClient } from '@tanstack/react-query';
import { seedProfileCache } from '@/lib/profile-cache-seed';
import { readProfileOpen } from '@/hooks/use-dehub-profile';

/**
 * Call it with the tap that opens somebody's profile, just before `navigate`:
 * the page starts with the face and name the tapped row already shows, and its
 * reads go out side by side with its code.
 */
export function readyProfile(
  queryClient: QueryClient,
  person: Parameters<typeof seedProfileCache>[1],
  viewer: string | undefined,
): void {
  seedProfileCache(queryClient, person, viewer);
  const username = person.username?.replace('@', '') || undefined;
  const address = person.address || undefined;
  readProfileOpen(queryClient, { username, userId: username ? undefined : address, viewer, address });
}
