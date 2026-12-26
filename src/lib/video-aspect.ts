import { hasStreamEnded } from '@/lib/live-status';

/**
 * The clip's width/height as the backend probed it at upload (`videoInfo`),
 * so a feed card reserves the right frame before its poster or metadata has
 * loaded. Undefined when the post carries no usable size.
 *
 * ffprobe reports the coded size, before any rotation flag, so a rotated
 * phone clip can come back sideways. The poster and the <video> element still
 * win once they are measured; this only replaces the 16:9 guess.
 */
export function storedVideoAspect(info: unknown): number | undefined {
  if (!info || typeof info !== 'object') return undefined;
  const { w, h } = info as { w?: unknown; h?: unknown };
  if (typeof w !== 'number' || typeof h !== 'number' || !(w > 0) || !(h > 0)) return undefined;
  const ratio = w / h;
  return Number.isFinite(ratio) && ratio > 0 ? ratio : undefined;
}

/**
 * True when the stored size is the shape the clip is shown at. Sizes recorded
 * from version 3 on apply the rotation flag, so they are the real shape and a
 * poster of another shape (a custom wide cover on a tall clip) must not
 * reshape the frame. Older sizes can be sideways and still give way.
 */
export function storedVideoSizeShown(info: unknown): boolean {
  if (!info || typeof info !== 'object') return false;
  const { v } = info as { v?: unknown };
  return typeof v === 'number' && v >= 3 && storedVideoAspect(info) !== undefined;
}

/**
 * The stored shape of a finished live's replay. The recording carries the size
 * it plays at; older ones only have the last frame of the broadcast, which can
 * be another shape because a broadcast can turn halfway.
 */
export function storedReplayAspect(stream: unknown): number | undefined {
  const { recording, frameSize } = (stream ?? {}) as { recording?: { size?: unknown } | null; frameSize?: unknown };
  return storedVideoAspect(recording?.size) ?? storedVideoAspect(frameSize);
}

/** The stored shape of any video post, so its card is laid out once. */
export function storedPostAspect(post: { videoInfo?: unknown; stream?: unknown }): { storedAspect?: number; storedAspectShown: boolean } {
  const stream = post.stream as { recording?: { size?: unknown } | null; frameSize?: unknown } | null | undefined;
  if (stream && hasStreamEnded(stream)) {
    return { storedAspect: storedReplayAspect(stream), storedAspectShown: !!storedVideoAspect(stream.recording?.size) };
  }
  const frame = storedVideoAspect(stream?.frameSize);
  if (frame) return { storedAspect: frame, storedAspectShown: true };
  return { storedAspect: storedVideoAspect(post.videoInfo), storedAspectShown: storedVideoSizeShown(post.videoInfo) };
}
