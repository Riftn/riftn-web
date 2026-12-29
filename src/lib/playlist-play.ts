/**
 * Playlist play
 * =============
 * "Play all" on a playlist (a public bookmark folder on a profile) and on a
 * folder in Bookmarks. Music goes to the corner player, which keeps going
 * through the list while you browse, until it is closed. Videos open in the
 * shorts viewer as a fixed list, one after another, the next one starting
 * when the last ends.
 *
 * Paid, held, members-only, followers-only, bounty and mature posts are left
 * out: neither player has a gate for them.
 *
 * @module lib/playlist-play
 */

import type { AudioPostTrack } from '@/lib/audio-post-playback';
import type { ShortVideo, VideoItem } from '@/types/feed.types';
import type { DeHubNFT } from '@/lib/api/dehub';
import { mapNFTToFeedItem } from '@/lib/nft-to-feed-item';
import { mapNFTToVideoItem as mapMusicItem } from '@/lib/music-feed-items';
import { videoItemToShort } from '@/lib/short-video';
import { videoPlaybackManager } from '@/lib/video-playback-manager';
import { isBrainrotPlayable, openPlaylistShorts, type BrainrotPost } from '@/lib/brainrot-feed';

export interface PlaylistMedia {
  tracks: AudioPostTrack[];
  videos: ShortVideo[];
}

export interface PlaylistLabels {
  untitled: string;
  creator: string;
}

/** The fields of a playlist row's post this reads. Anything else passes through. */
type PlaylistPost = BrainrotPost & {
  postType?: string;
  audioUrl?: string;
  visibility?: string | null;
  streamKey?: string;
};

/** What either mapper hands back, as far as this reads it. */
type MappedPost = {
  id: string;
  type?: string;
  title?: string;
  channel?: string;
  thumbnail?: string;
  channelAvatar?: string;
  audioUrl?: string;
  videoUrl?: string;
  hlsUrl?: string;
  isLive?: boolean;
  isPPV?: boolean;
  isLocked?: boolean;
  subscriberPlans?: unknown[];
  visibility?: string | null;
};

/** A folder row carries the post under `post`; a feed row is the post. */
function postOf(row: unknown): PlaylistPost | null {
  if (!row || typeof row !== 'object') return null;
  const r = row as { post?: unknown };
  return (r.post && typeof r.post === 'object' ? r.post : row) as PlaylistPost;
}

/** The playlist's music and videos, in playlist order, each post once. */
export function playlistMedia(rows: readonly unknown[], labels: PlaylistLabels): PlaylistMedia {
  const tracks: AudioPostTrack[] = [];
  const videos: ShortVideo[] = [];
  const seen = new Set<string>();
  for (const row of rows) {
    const post = postOf(row);
    if (!post || post.tokenId == null) continue;
    const id = String(post.tokenId);
    if (seen.has(id)) continue;
    seen.add(id);
    // Music posts only carry their file through the music mapper; the feed
    // mapper reads them as plain posts.
    const isMusic = post.postType === 'audio' || post.postType === 'feed-audio' || !!post.audioUrl;
    let v: MappedPost;
    try {
      v = (isMusic ? mapMusicItem(post as unknown as DeHubNFT, 0) : mapNFTToFeedItem(post as unknown as DeHubNFT)) as unknown as MappedPost;
    } catch {
      continue;
    }
    const visibility = v.visibility || post.visibility;
    const gated = !!v.isPPV || !!v.isLocked || !!(v.subscriberPlans?.length || post.plansDetails?.length)
      || (!!visibility && visibility !== 'public');
    if (gated) continue;
    if (isMusic) {
      if (!v.audioUrl) continue;
      tracks.push({
        tokenId: String(v.id),
        audioUrl: v.audioUrl,
        title: v.title || labels.untitled,
        artist: v.channel || labels.creator,
        artworkUrl: v.thumbnail || v.channelAvatar || null,
      });
      continue;
    }
    if (v.type === 'video' && (v.videoUrl || v.hlsUrl) && !v.isLive && !post.streamKey && isBrainrotPlayable(post)) {
      videos.push(videoItemToShort(v as unknown as VideoItem));
    }
  }
  return { tracks, videos };
}

function shuffled<T>(list: readonly T[]): T[] {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

export async function playPlaylistMusic(tracks: AudioPostTrack[], shuffle = false): Promise<void> {
  if (!tracks.length) return;
  const { playAudioQueue } = await import('@/lib/audio-post-playback');
  playAudioQueue(tracks, { shuffle });
}

export function playPlaylistVideos(videos: ShortVideo[], shuffle = false): void {
  if (!videos.length) return;
  // The page's own feed clips stop, as they do when a feed video opens in the viewer.
  videoPlaybackManager.pauseAll();
  openPlaylistShorts(shuffle ? shuffled(videos) : videos);
}

/** Play all reaches this far into a long playlist. */
export const PLAYLIST_PLAY_MAX = 200;

/** Every post of a public playlist, page after page, up to PLAYLIST_PLAY_MAX. */
export async function loadAllPublicPlaylistItems(address: string, playlistId: string): Promise<unknown[]> {
  const { getPublicPlaylistItems } = await import('@/lib/api/dehub');
  const out: unknown[] = [];
  let cursor: string | null = null;
  for (let page = 0; page < 10 && out.length < PLAYLIST_PLAY_MAX; page++) {
    const res = await getPublicPlaylistItems(address, playlistId, { limit: 50, cursor });
    out.push(...(res.result || []));
    if (!res.hasMore || !res.nextCursor) break;
    cursor = res.nextCursor;
  }
  return out.slice(0, PLAYLIST_PLAY_MAX);
}
