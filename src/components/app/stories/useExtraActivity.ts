import { useQuery } from "@tanstack/react-query";
import { rankActivity, RIFTN_ACCOUNT, type Extra } from "./activity";
import { useNavigate } from "react-router-dom";
import { useScheduledSpaces } from "@/contexts/StageContext";
import { useHomePostFilter } from "@/hooks/use-home-post-filter";
import { useKidsModeLock } from "@/hooks/use-kids-mode";
import { useDeHubLive } from "@/hooks/use-dehub-feed";
import { useEvents } from "@/hooks/use-events";
import { extractReplayUrl } from "@/lib/live-replay";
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
  recording?: { durationSec?: number };
}

export function useExtraActivity(viewer: string, enabled: boolean) {
  const kids = useKidsModeLock();
  const visible = useHomePostFilter();
  const active = enabled && !kids;
  const navigate = useNavigate();
  const spaces = useScheduledSpaces();
  const live = useDeHubLive({ enabled: active });
  const streams: Stream[] = live.data?.pages.flatMap(page => page.data) || [];
  const options = { enabled: active, staleTime: 120_000, retry: false };
  const market = useQuery({
    ...options, queryKey: ["shelf-mints", viewer],
    queryFn: () => apiCall<{ items: MarketActivityEvent[] }>("/api/market/activity", { params: { limit: 40 } }),
  });
  const official = useQuery({
    ...options, queryKey: ["shelf-official", viewer],
    queryFn: async () => (await searchNFTs({ creator_id: RIFTN_ACCOUNT, sortMode: "new", unit: 4 })).data,
  });
  const events = useEvents(null, "upcoming", active);
  const rows: Extra[] = [];
  if (!active) return rows;
  for (const stage of spaces) {
    if (!stage.scheduled_at || stage.status !== "scheduled") continue;
    const wallet = stage.host_wallet_address;
    rows.push({ kind: "scheduledStage", id: stage.id, wallet, name: stage.host_username || wallet,
      avatar: stage.host_avatar, at: stage.scheduled_at, open: () => navigate("/stages/" + stage.id) });
  }
  for (const stream of streams) {
    const id = stream._id || stream.streamId;
    const account = stream.account || stream.streamer;
    const wallet = stream.address || account?.address;
    if (!id || !wallet || !visible(stream)) continue;
    const identity = { id, wallet, name: account?.displayName || account?.username || wallet, avatar: account?.avatarImageUrl };
    const at = stream.scheduledFor || stream.scheduledAt;
    if (at && stream.status?.toLowerCase() === "scheduled" && stream.tokenId != null) {
      rows.push({ ...identity, kind: "scheduledLive", at, open: () => navigate("/app/post/" + stream.tokenId) });
    } else if (stream.endedAt && extractReplayUrl(stream)) {
      const seconds = Math.floor(stream.recording?.durationSec || 0);
      rows.push({ ...identity, kind: "replay", at: stream.endedAt,
        detail: seconds > 0 ? Math.floor(seconds / 60) + ":" + String(seconds % 60).padStart(2, "0") : undefined,
        open: () => navigate("/app/post/" + id) });
    }
  }
  for (const event of market.data?.items || []) {
    const id = event.item.postId;
    if (!id || event.verb !== "minted") continue;
    const actor = event.actor;
    rows.push({ kind: "mint", id, wallet: actor.address, name: actor.displayName || actor.username || actor.address,
      avatar: actor.avatarImageUrl, at: event.at, open: () => navigate("/app/post/" + id + "/info") });
  }
  for (const event of events.data || []) {
    if (event.is_private || event.community_id || !event.event_number) continue;
    const wallet = event.creator_wallet_address;
    rows.push({ kind: "event", id: event.id, wallet, name: event.creator_username || wallet, avatar: event.creator_avatar,
      at: event.starts_at, open: () => navigate("/app/events/" + event.event_number) });
  }
  const post = official.data?.find(p => p.minter?.toLowerCase() === RIFTN_ACCOUNT && p.tokenId != null && visible(p));
  if (post) rows.push({ kind: "post", id: String(post.tokenId), wallet: RIFTN_ACCOUNT, name: "Riftn",
    avatar: post.minterAvatarUrl || post.minterUser?.avatarImageUrl || post.creator?.avatarImageUrl,
    at: post.createdAt, open: () => navigate("/app/post/" + post.tokenId) });
  return rankActivity(rows, Date.now());
}
