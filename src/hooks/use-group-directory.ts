import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useMemo } from "react";
import { supabase } from "@/integrations/supabase/client";
import { withWalletHeader } from "@/lib/supabase-wallet-client";
import { isPublicChatCommunity, RIFTN_COMMUNITY_ID } from "@/lib/community-kinds";
import { useOnlineMembers } from "@/lib/online-presence";
import { getLiveChatMessagePage } from "@/lib/api/dehub/livechat";
import type { Community } from "./use-communities";
import { pollLoaded } from "@/lib/poll-loaded";

export type GroupSort = "trending" | "new" | "favorites";
const HOUR = 3_600_000;

// Global chat lives on the live-chat service rather than in community_chat_messages.
async function globalMessagesSince(since: number, signal: AbortSignal, signedIn: boolean) {
  let before: string | undefined;
  let count = 0;
  while (!signal.aborted) {
    const page = await getLiveChatMessagePage("global", { limit: 100, before, signedIn });
    const oldest = page.messages[page.messages.length - 1];
    for (const message of page.messages) {
      if (Date.parse(message.createdAt) >= since && message.messageType !== "system") count++;
    }
    if (!page.hasMore || !oldest || Date.parse(oldest.createdAt) < since) break;
    const cursor = oldest.id || (oldest as { _id?: string })._id;
    if (!cursor || before === cursor) break;
    before = cursor;
  }
  return count;
}

function readFavorites(key: string): string[] {
  try {
    const ids = JSON.parse(localStorage.getItem(key) ?? "[]");
    return Array.isArray(ids) ? ids.filter(id => typeof id === "string") : [];
  } catch {
    return [];
  }
}

export function useGroupDirectory(enabled: boolean, walletAddress: string | null | undefined, mode: GroupSort, search: string) {
  const wallet = walletAddress?.toLowerCase() || null;
  const active = enabled;
  const queryClient = useQueryClient();
  const key = `group-favorites:${wallet ?? "guest"}`;
  const { data: favorites = [] } = useQuery({
    queryKey: [key],
    queryFn: () => readFavorites(key),
    enabled: false,
    initialData: () => readFavorites(key),
    meta: { persist: false },
  });
  const toggle = (id: string) => {
    const current = queryClient.getQueryData<string[]>([key]) ?? [];
    const next = current.includes(id) ? current.filter(value => value !== id) : [...current, id];
    try {
      localStorage.setItem(key, JSON.stringify(next));
    } catch {
      // Keep the selection for this session if storage is unavailable.
    }
    queryClient.setQueryData([key], next);
  };

  // Discover groups independently of the community page's top-100 cutoff.
  const directory = useQuery({
    queryKey: ["communities", "groups", wallet],
    enabled: active,
    staleTime: 60_000,
    refetchInterval: pollLoaded(active ? 60_000 : false),
    queryFn: async ({ signal }) => {
      const rows: Community[] = [];
      for (let offset = 0; ; offset += 500) {
        const { data, error } = await withWalletHeader(supabase.from("communities").select("*")
          .or(`kind.eq.group,id.eq.${RIFTN_COMMUNITY_ID}`)
          .order("created_at", { ascending: false }).order("id")
          .range(offset, offset + 499).abortSignal(signal), wallet);
        if (error) throw error;
        rows.push(...(data ?? []) as unknown as Community[]);
        if (!data || data.length < 500) return rows;
      }
    },
  });
  const ids = useMemo(() => (directory.data ?? []).map(group => group.id).sort(), [directory.data]);
  const trending = active && mode === "trending" && ids.length > 0;
  const online = useOnlineMembers(trending);
  const { data: messages } = useQuery({
    queryKey: ["group-hourly-messages", wallet, ids],
    enabled: trending,
    refetchInterval: pollLoaded(trending ? 60_000 : false),
    staleTime: 30_000,
    queryFn: async ({ signal }) => {
      const since = Date.now() - HOUR;
      const counts: Record<string, number> = {};
      const rooms = ids.filter(id => !isPublicChatCommunity(id));
      for (let start = 0; start < rooms.length; start += 50) {
        for (let offset = 0; ; offset += 500) {
          const { data, error } = await withWalletHeader(supabase.from("community_chat_messages")
            .select("community_id").in("community_id", rooms.slice(start, start + 50))
            .gte("created_at", new Date(since).toISOString()).order("created_at").order("id")
            .range(offset, offset + 499).abortSignal(signal), wallet);
          if (error) throw error;
          for (const row of data ?? []) counts[row.community_id] = (counts[row.community_id] ?? 0) + 1;
          if (!data || data.length < 500) break;
        }
      }
      return counts;
    },
  });
  const { data: globalCount } = useQuery({
    queryKey: ["group-hourly-global", wallet],
    enabled: trending && ids.includes(RIFTN_COMMUNITY_ID),
    refetchInterval: pollLoaded(trending ? 60_000 : false),
    staleTime: 30_000,
    queryFn: ({ signal }) => globalMessagesSince(Date.now() - HOUR, signal, !!wallet),
  });
  // Fetch only the memberships that can contribute to the visible count.
  const present = useMemo(() => [...online].sort(), [online]);
  const { data: members } = useQuery({
    queryKey: ["group-online-members", wallet, ids, present],
    enabled: trending && online.size > 0,
    staleTime: 60_000,
    refetchInterval: pollLoaded(trending ? 120_000 : false),
    meta: { persist: false },
    gcTime: 0,
    queryFn: async ({ signal }) => {
      const rows: { community_id: string; wallet_address: string }[] = [];
      for (let start = 0; start < present.length; start += 50) {
        for (let offset = 0; ; offset += 500) {
          const { data, error } = await withWalletHeader(supabase.from("community_members")
            .select("community_id,wallet_address").eq("status", "active")
            .in("wallet_address", present.slice(start, start + 50)).order("id")
            .range(offset, offset + 499).abortSignal(signal), wallet);
          if (error) throw error;
          rows.push(...(data ?? []));
          if (!data || data.length < 500) break;
        }
      }
      return rows;
    },
  });
  const groups = useMemo(() => {
    const term = search.trim().toLowerCase();
    const rows = (directory.data ?? []).filter(group => group.name.toLowerCase().includes(term));
    if (mode === "new") return rows.filter(group => Date.parse(group.created_at) >= Date.now() - 168 * HOUR);
    if (mode === "favorites") return rows.filter(group => favorites.includes(group.id));
    const score: Record<string, number> = { ...messages, [RIFTN_COMMUNITY_ID]: globalCount ?? 0 };
    for (const member of members ?? []) {
      if (online.has(member.wallet_address.toLowerCase())) {
        score[member.community_id] = (score[member.community_id] ?? 0) + 1;
      }
    }
    return rows.sort((a, b) => (score[b.id] ?? 0) - (score[a.id] ?? 0));
  }, [directory.data, directory.dataUpdatedAt, search, mode, favorites, messages, globalCount, members, online]);
  return { groups, favorites, toggle, directory };
}
