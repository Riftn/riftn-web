import { useQuery } from '@tanstack/react-query';
import { useAuth } from '@/contexts/AuthContext';
import { readReminders } from '@/lib/event-reminders';

export const eventRemindersKey = (eventId: string | undefined) => ['event-reminders', eventId];

/** Only a host may read them, so ask only for one. */
export function useEventReminders(eventId: string | undefined, host: boolean) {
  const { walletAddress } = useAuth();
  return useQuery({
    queryKey: eventRemindersKey(eventId),
    enabled: !!eventId && host && !!walletAddress,
    staleTime: 30_000,
    retry: 1,
    queryFn: () => readReminders(eventId!),
  });
}
