import { useTranslation as _useCopy } from 'react-i18next';
/**
 * Events Hooks
 * =============
 * CRUD + RSVP hooks for community_events and community_event_rsvps tables.
 */

import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { withWalletHeader } from '@/lib/supabase-wallet-client';
import { useAuth } from '@/contexts/AuthContext';
import { toast } from 'sonner';
import { translateCopy as _translateCopy } from '@/i18n/copy';

export interface CommunityEvent {
  id: string;
  event_number: number;
  community_id: string | null;
  creator_wallet_address: string;
  creator_username: string | null;
  creator_avatar: string | null;
  title: string;
  description: string | null;
  cover_image_url: string | null;
  location: string | null;
  starts_at: string;
  ends_at: string | null;
  going_count: number;
  interested_count: number;
  gate_fee: number;
  is_private: boolean;
  created_at: string;
}

export type RsvpStatus = 'going' | 'interested' | 'pending' | 'approved' | 'denied';

export interface EventRsvp {
  id: string;
  event_id: string;
  wallet_address: string;
  status: RsvpStatus;
  created_at: string;
}

// Fetch events, optionally filtered by community
export function useEvents(communityId?: string | null, filter?: 'upcoming' | 'past' | 'my', enabled = true, refetchInterval: number | false = false) {
  const { walletAddress } = useAuth();


  return useQuery({
    queryKey: ['events', communityId ?? 'global', filter ?? 'all', walletAddress],
    enabled,
    refetchInterval,
    queryFn: async () => {
      const now = new Date().toISOString();
      let query = supabase
        .from('community_events')
        .select('*');

      if (communityId) {
        query = query.eq('community_id', communityId);
      } else if (communityId === null) {
        // Standalone page: show all events (both global and community)
      }

      if (filter === 'upcoming') {
        query = query.or(`ends_at.gt.${now},and(ends_at.is.null,starts_at.gte.${now})`).order('starts_at', { ascending: true });
      } else if (filter === 'past') {
        query = query.or(`ends_at.lte.${now},and(ends_at.is.null,starts_at.lt.${now})`).order('starts_at', { ascending: false });
      } else if (filter === 'my' && walletAddress) {
        query = query.eq('creator_wallet_address', walletAddress.toLowerCase()).order('starts_at', { ascending: false });
      } else {
        query = query.order('starts_at', { ascending: true });
      }

      const { data, error } = await query;
      if (error) throw error;
      return (data ?? []) as CommunityEvent[];
    },
  });
}

// Get user's RSVP for a specific event
export function useEventRsvp(eventId: string | undefined) {
  const { walletAddress } = useAuth();

  return useQuery({
    queryKey: ['event-rsvp', eventId, walletAddress],
    enabled: !!eventId && !!walletAddress,
    queryFn: async () => {
      const { data, error } = await withWalletHeader(
        supabase
          .from('community_event_rsvps')
          .select('*')
          .eq('event_id', eventId!)
          .eq('wallet_address', walletAddress!.toLowerCase())
          .maybeSingle(),
        walletAddress
      );
      if (error) throw error;
      return data as EventRsvp | null;
    },
  });
}

// Get all RSVPs for an event
export function useEventRsvps(eventId: string | undefined) {
  return useQuery({
    queryKey: ['event-rsvps', eventId],
    enabled: !!eventId,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('community_event_rsvps')
        .select('*')
        .eq('event_id', eventId!)
        .order('created_at', { ascending: true });
      if (error) throw error;
      return (data ?? []) as EventRsvp[];
    },
  });
}

// Toggle RSVP (going/interested/pending/remove)
export function useToggleRsvp() {
  const { walletAddress } = useAuth();
  const queryClient = useQueryClient();

  return useMutation({
    mutationKey: ['event-rsvp-write', walletAddress],
    onMutate: async ({ eventId, status, open }) => {
      const event = queryClient.getQueryData<CommunityEvent>(['event', eventId]) ??
        queryClient.getQueriesData<CommunityEvent[]>({ queryKey: ['events'] }).flatMap(([, rows]) => rows ?? []).find(row => row.id === eventId);
      const openToAll = event ? !event.is_private && !(event.gate_fee > 0) : open;
      if (!walletAddress || !openToAll || status === 'pending') return;
      const key = ['event-rsvp', eventId, walletAddress];
      const guestsKey = ['event-rsvps', eventId];
      const me = walletAddress.toLowerCase();
      await Promise.all([queryClient.cancelQueries({ queryKey: key }), queryClient.cancelQueries({ queryKey: guestsKey, exact: true }), queryClient.cancelQueries({ queryKey: ['events'] }), queryClient.cancelQueries({ queryKey: ['event', eventId] })]);
      const guests = queryClient.getQueryData<EventRsvp[]>(guestsKey);
      const guest = guests?.find(row => row.wallet_address.toLowerCase() === me);
      const own = queryClient.getQueryData<EventRsvp | null>(key);
      const previous = own === undefined && guests ? guest ?? null : own;
      // Unknown prior status cannot safely determine the count delta.
      if (previous === undefined) return;
      const counts = event && {
        going_count: Math.max(0, event.going_count + Number(status === 'going') - Number(previous?.status === 'going' || previous?.status === 'approved')),
        interested_count: Math.max(0, event.interested_count + Number(status === 'interested') - Number(previous?.status === 'interested')),
      };
      queryClient.setQueryData(key, status === 'remove' ? null : { ...previous, event_id: eventId, wallet_address: me, status });
      queryClient.setQueryData<EventRsvp[]>(guestsKey, rows => rows && (status === 'remove'
        ? rows.filter(row => row.wallet_address.toLowerCase() !== me)
        : guest
          ? rows.map(row => row.wallet_address.toLowerCase() === me ? { ...row, status } : row)
          : [...rows, { id: `mine-${eventId}`, event_id: eventId, wallet_address: me, status, created_at: new Date().toISOString() }]));
      if (counts) {
        queryClient.setQueriesData<CommunityEvent[]>({ queryKey: ['events'] }, rows => rows?.map(row => row.id === eventId ? { ...row, ...counts } : row));
        queryClient.setQueryData<CommunityEvent>(['event', eventId], row => row ? { ...row, ...counts } : row);
      }
      return { key, previous, event, guestsKey, guest, me };
    },
    onError: (_error, { eventId }, context) => {
      toast.error(_translateCopy('events.rsvpFailed', { defaultValue: 'Could not save your answer' }));
      if (!context) return;
      queryClient.setQueryData(context.key, context.previous);
      queryClient.setQueryData<EventRsvp[]>(context.guestsKey, rows => {
        const others = rows?.filter(row => row.wallet_address.toLowerCase() !== context.me);
        return others && context.guest ? [...others, context.guest].sort((a, b) => a.created_at.localeCompare(b.created_at)) : others;
      });
      const { event } = context;
      if (!event) return;
      const counts = { going_count: event.going_count, interested_count: event.interested_count };
      queryClient.setQueriesData<CommunityEvent[]>({ queryKey: ['events'] }, rows => rows?.map(row => row.id === eventId ? { ...row, ...counts } : row));
      queryClient.setQueryData<CommunityEvent>(['event', eventId], row => row ? { ...row, ...counts } : row);
    },
    mutationFn: async ({ eventId, status }: {
      eventId: string;
      status: 'going' | 'interested' | 'pending' | 'remove';
      /** The caller knows the event is public and free, so the answer can show before the event itself is loaded. */
      open?: boolean;
    }) => {
      if (!walletAddress) throw new Error(_translateCopy("copy.76d1efbeed2d", { defaultValue: "Not authenticated" }));
      const addr = walletAddress.toLowerCase();

      if (status === 'remove') {
        const { error } = await withWalletHeader(
          supabase
            .from('community_event_rsvps')
            .delete()
            .eq('event_id', eventId)
            .eq('wallet_address', addr),
          walletAddress
        );
        if (error) throw error;
        return null;
      }

      // Upsert
      const { data, error } = await withWalletHeader(
        supabase
          .from('community_event_rsvps')
          .upsert(
            { event_id: eventId, wallet_address: addr, status },
            { onConflict: 'event_id,wallet_address' }
          )
          .select()
          .single(),
        walletAddress
      );
      if (error) throw error;
      return data;
    },
    onSuccess: (data, variables) => {
      queryClient.setQueryData(['event-rsvp', variables.eventId, walletAddress], data);
      queryClient.invalidateQueries({ queryKey: ['event-rsvp', variables.eventId] });
      queryClient.invalidateQueries({ queryKey: ['event-rsvps', variables.eventId] });
      queryClient.invalidateQueries({ queryKey: ['event', variables.eventId] });
      queryClient.invalidateQueries({ queryKey: ['events'], refetchType: 'none' });
    },
  });
}

// Creator manage RSVP requests (approve/deny)
export function useManageRsvp() {
  const { walletAddress } = useAuth();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({ rsvpId, eventId, newStatus }: { rsvpId: string; eventId: string; newStatus: 'approved' | 'denied' }) => {
      if (!walletAddress) throw new Error(_translateCopy("copy.76d1efbeed2d", { defaultValue: "Not authenticated" }));
      // Update the RSVP status — RLS allows event creator to update via wallet header
      const { error } = await withWalletHeader(
        supabase
          .from('community_event_rsvps')
          .update({ status: newStatus } as any)
          .eq('id', rsvpId),
        walletAddress
      );
      if (error) throw error;
    },
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({ queryKey: ['event-rsvps', variables.eventId] });
      queryClient.invalidateQueries({ queryKey: ['event', variables.eventId] });
      toast.success(variables.newStatus === 'approved' ? _translateCopy("copy.b07efc4b3f44", { defaultValue: "Request approved" }) : _translateCopy("copy.1d01fc5159dc", { defaultValue: "Request denied" }));
    },
  });
}

// Create event
export function useCreateEvent() {
  const { t: _copy } = _useCopy();
  const { walletAddress } = useAuth();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (event: {
      title: string;
      description?: string;
      location?: string;
      starts_at: string;
      ends_at?: string;
      cover_image_url?: string;
      community_id?: string;
      creator_username?: string;
      creator_avatar?: string;
      gate_fee?: number;
      is_private?: boolean;
    }) => {
      if (!walletAddress) throw new Error(_translateCopy("copy.76d1efbeed2d", { defaultValue: "Not authenticated" }));
      const { data, error } = await withWalletHeader(
        supabase
          .from('community_events')
          .insert({
            ...event,
            creator_wallet_address: walletAddress.toLowerCase(),
          })
          .select()
          .single(),
        walletAddress
      );
      if (error) throw error;
      return data as CommunityEvent;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['events'] });
      toast.success(_copy("copy.0de0253da6f1", { defaultValue: "Event created!" }));
    },
    onError: () => {
      toast.error(_copy("copy.d980d2b4ac8b", { defaultValue: "Failed to create event" }));
    },
  });
}

// Update event (creator only)
export function useUpdateEvent() {
  const { t: _copy } = _useCopy();
  const { walletAddress } = useAuth();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({ eventId, updates }: {
      eventId: string;
      updates: {
        title?: string;
        description?: string | null;
        location?: string | null;
        starts_at?: string;
        ends_at?: string | null;
        cover_image_url?: string | null;
      };
    }) => {
      if (!walletAddress) throw new Error(_translateCopy("copy.76d1efbeed2d", { defaultValue: "Not authenticated" }));
      const { data, error } = await withWalletHeader(
        supabase
          .from('community_events')
          .update(updates)
          .eq('id', eventId)
          .select()
          .single(),
        walletAddress
      );
      if (error) throw error;
      return data as CommunityEvent;
    },
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({ queryKey: ['event', variables.eventId] });
      queryClient.invalidateQueries({ queryKey: ['events'] });
      toast.success(_copy("copy.1603d5423679", { defaultValue: "Event updated!" }));
    },
    onError: () => {
      toast.error(_copy("copy.ab77f2abb3ae", { defaultValue: "Failed to update event" }));
    },
  });
}


// Delete event
export function useDeleteEvent() {
  const { t: _copy } = _useCopy();
  const { walletAddress } = useAuth();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (eventId: string) => {
      if (!walletAddress) throw new Error(_translateCopy("copy.76d1efbeed2d", { defaultValue: "Not authenticated" }));
      const { error } = await withWalletHeader(
        supabase.from('community_events').delete().eq('id', eventId),
        walletAddress
      );
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['events'] });
      toast.success(_copy("copy.5b7a1ac615bb", { defaultValue: "Event deleted" }));
    },
  });
}
