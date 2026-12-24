import { useEffect, useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { JACKPOT_PATH, useShelfJackpot, type ShelfJackpot } from "@/lib/jackpot-shelf";
import { tvPath, useShelfTv, type ShelfTv } from "@/lib/shelf-tv";
import { rankActivity, RIFTN_ACCOUNT, type Extra } from "./activity";
import { useNavigate } from "react-router-dom";
import { useScheduledSpaces, useSpacesLoading } from "@/contexts/StageContext";
import { useHomePostFilter } from "@/hooks/use-home-post-filter";
import { useKidsModeLock } from "@/hooks/use-kids-mode";
import { mapApiLiveStreamToLocal, useDeHubLive } from "@/hooks/use-dehub-feed";
import { useEvents } from "@/hooks/use-events";
import { extractReplayUrl } from "@/lib/live-replay";
import { resolveViewCount } from "@/lib/engagement";
import { cacheNftForNavigation } from "@/lib/post-cache";
import { searchNFTs } from "@/lib/api/dehub/feed";
import { apiCall } from "@/lib/api/dehub/core";
import type { MarketActivityEvent } from "@/hooks/use-market-activity";

interface Stream {
  _id?: string;
  streamId?: string;
  tokenId?: string | number;
  address?: string;
  account?: { address?: string; displayName?: string | null; username?: string | null; avatarImageUrl?: string | null };
  streamer?: Stream["account"];
  status?: string;
  scheduledAt?: string;
  scheduledFor?: string;
  endedAt?: string;
}

/** True once the browser has a quiet moment after the first paint, or at once when in a hurry. */
function useQuietMoment(hurry: boolean) {
  const [quiet, setQuiet] = useState(hurry);
  useEffect(() => {
    if (hurry) return setQuiet(true);
    if (typeof window.requestIdleCallback === "function") {
      const id = window.requestIdleCallback(() => setQuiet(true), { timeout: 1500 });
      return () => window.cancelIdleCallback(id);
    }
    const id = window.setTimeout(() => setQuiet(true), 200);
    return () => window.clearTimeout(id);
  }, [hurry]);
  return quiet;
}

export function useExtraActivity(viewer: string, enabled: boolean, hurry = false): { rows: Extra[]; jackpot: ShelfJackpot | null; openJackpot: () => void; tv: ShelfTv | null; openTv: () => void; openRow: (row: Extra) => void; loading: boolean } {
  const kids = useKidsModeLock();
  const visible = useHomePostFilter();
  const active = enabled && !kids;
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const spaces = useScheduledSpaces();
  const spacesLoading = useSpacesLoading();
  const live = useDeHubLive({ enabled: active });
  // Mints, news and events are extras: with a row from last time on screen they
  // start after Home itself has settled. Without one the row waits for them.
  const quiet = useQuietMoment(hurry);
  const options = { enabled: active && quiet, staleTime: 120_000, retry: false };
  const market = useQuery({
    ...options, queryKey: ["shelf-mints", viewer],
    queryFn: () => apiCall<{ items: MarketActivityEvent[] }>("/api/market/activity", { params: { limit: 40 } }),
  });
  const official = useQuery({
    ...options, queryKey: ["shelf-official", viewer],
    queryFn: async () => (await searchNFTs({ creator_id: RIFTN_ACCOUNT, sortMode: "new", unit: 4 })).data,
  });
  const { jackpot, loading: jackpotLoading } = useShelfJackpot(active && quiet);
  const tv = useShelfTv(active && quiet);
  const events = useEvents(null, "upcoming", active && quiet);
  // Up to 200 lives are read here, so only new data (or a new minute, which
  // starts and ends things) goes through them again, not every redraw.
  const minute = Math.floor(Date.now() / 60_000);
  const rows = useMemo(() => {
    const found: Extra[] = [];
    if (!active) return found;
    const streams: Stream[] = live.data?.pages.flatMap(page => page.data) || [];
    for (const stage of spaces) {
      if (!stage.scheduled_at || stage.status !== "scheduled") continue;
      const wallet = stage.host_wallet_address;
      found.push({ kind: "scheduledStage", id: stage.id, wallet, name: stage.host_username || wallet,
        avatar: stage.host_avatar, at: stage.scheduled_at, title: stage.title, path: "/stages/" + stage.id, open: () => navigate("/stages/" + stage.id) });
    }
    for (const stream of streams) {
      const id = stream._id || stream.streamId;
      const account = stream.account || stream.streamer;
      const wallet = stream.address || account?.address;
      if (!id || !wallet || !visible(stream)) continue;
      const local = mapApiLiveStreamToLocal(stream as Parameters<typeof mapApiLiveStreamToLocal>[0], 0);
      const identity = { id, wallet, name: account?.displayName || account?.username || wallet, avatar: account?.avatarImageUrl,
        cover: local.thumbnail || null, title: local.title || null };
      const at = stream.scheduledFor || stream.scheduledAt;
      if (at && stream.status?.toLowerCase() === "scheduled" && stream.tokenId != null) {
        found.push({ ...identity, kind: "scheduledLive", at, tokenId: String(stream.tokenId), path: "/app/post/" + stream.tokenId, open: () => navigate("/app/post/" + stream.tokenId) });
      } else if (stream.endedAt && extractReplayUrl(stream)) {
        found.push({ ...identity, kind: "replay", at: stream.endedAt, replayUrl: extractReplayUrl(stream), views: local.postViews,
          tokenId: stream.tokenId != null ? String(stream.tokenId) : null,
          path: "/app/post/" + id, open: () => navigate("/app/post/" + id) });
      }
    }
    for (const event of market.data?.items || []) {
      const id = event.item.postId;
      if (!id || event.verb !== "minted") continue;
      const actor = event.actor;
      found.push({ kind: "mint", id, wallet: actor.address, name: actor.displayName || actor.username || actor.address,
        avatar: actor.avatarImageUrl, at: event.at, cover: event.item.image, title: event.item.name, tokenId: id, openPost: () => navigate("/app/post/" + id),
        price: event.amount != null && event.amount > 0 && event.symbol ? `${+event.amount.toFixed(4)} ${event.symbol}` : null,
        nft: event.item.chainId != null && event.item.contract && event.item.tokenId
          ? { chainId: event.item.chainId, contract: event.item.contract, tokenId: event.item.tokenId } : undefined,
        path: "/app/post/" + id + "/info", open: () => navigate("/app/post/" + id + "/info") });
    }
    for (const event of events.data || []) {
      if (event.is_private || event.community_id || !event.event_number) continue;
      const wallet = event.creator_wallet_address;
      found.push({ kind: "event", id: event.id, wallet, name: event.creator_username || wallet, avatar: event.creator_avatar,
        at: event.starts_at, cover: event.cover_image_url, title: event.title, place: event.location && !/^https?:/i.test(event.location) ? event.location : null,
        going: event.going_count, rsvpOpen: !event.gate_fee,
        path: "/app/events/" + event.event_number, open: () => navigate("/app/events/" + event.event_number) });
    }
    const post = official.data?.find(p => p.minter?.toLowerCase() === RIFTN_ACCOUNT && p.tokenId != null && visible(p));
    if (post) found.push({ kind: "post", id: String(post.tokenId), wallet: RIFTN_ACCOUNT, name: "Riftn",
      avatar: post.minterAvatarUrl || post.minterUser?.avatarImageUrl || post.creator?.avatarImageUrl,
      at: post.createdAt, cover: post.imageUrl || post.thumbnail_url || null, title: post.title || null,
      text: post.description || null, tokenId: String(post.tokenId), video: post.videoUrl || null, views: resolveViewCount(post),
      path: "/app/post/" + post.tokenId, open: () => { cacheNftForNavigation(queryClient, post); navigate("/app/post/" + post.tokenId); } });
    return rankActivity(found, Date.now());
  // eslint-disable-next-line react-hooks/exhaustive-deps -- a new minute starts and ends things
  }, [active, minute, spaces, live.data, market.data, events.data, official.data, visible, navigate, queryClient]);
  // For a row kept from the last visit, which has no links of its own.
  const openRow = (row: Extra) => {
    const same = rows.find(({ kind, id }) => kind === row.kind && id === row.id);
    if (same) same.open(); else if (row.path) navigate(row.path);
  };
  return { rows, openRow, jackpot, openJackpot: () => navigate(JACKPOT_PATH), tv, openTv: () => { if (tv) navigate(tvPath(tv.id)); }, loading: active && (!quiet || spacesLoading || live.isLoading || market.isLoading || events.isLoading || official.isLoading || jackpotLoading || !tv) };
}
