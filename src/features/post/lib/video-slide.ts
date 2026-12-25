import { buildHlsUrl, buildImageUrl, buildVideoUrl } from '@/lib/media-url';
import { formatDuration } from '@/lib/feed-utils';
import { toStoryboard } from '@/lib/storyboard';
import { storedVideoAspect, storedVideoSizeShown } from '@/lib/video-aspect';
import type { DeHubNFT } from '@/lib/api/dehub';
import type { VideoItem } from '@/types/feed.types';

/**
 * What a carousel slide changes on its post's card: only the picture and the
 * file it plays. Title, creator, likes and comments stay the post's own.
 */
export function videoSlideSource(slide: DeHubNFT): Partial<VideoItem> {
  return {
    playbackId: String(slide.tokenId),
    thumbnail: buildImageUrl(slide.tokenId, slide.imageUrl || slide.thumbnail_url),
    videoUrl: buildVideoUrl(slide.tokenId) || slide.videoUrl || undefined,
    hlsUrl: buildHlsUrl(slide.hlsUrl),
    transcodingStatus: slide.transcodingStatus,
    storyboard: toStoryboard(slide.storyboard),
    storedAspect: storedVideoAspect(slide.videoInfo),
    storedAspectShown: storedVideoSizeShown(slide.videoInfo),
    duration: formatDuration(slide.videoDuration || slide.duration),
    durationSeconds: Number(slide.videoDuration || slide.duration) || undefined,
  };
}
