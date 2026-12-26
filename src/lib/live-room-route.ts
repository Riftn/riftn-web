const historyIndex = () => (window.history.state as { idx?: number } | null)?.idx ?? 0;
const openedAt = typeof window === 'undefined' ? 0 : historyIndex();

/** The live of the link this visit started on, as index.html drew it (src/boot/first-posts.ts), until the person moves on. */
export function drawnLive(): Element | undefined {
  if (typeof window === 'undefined' || historyIndex() !== openedAt) return undefined;
  return (window as Window & { __firstLive__?: Element }).__firstLive__;
}

/** A visual hint only. The post response still controls access and playback. */
export function opensLiveRoom(path: string, state: unknown): boolean {
  return (state as { liveRoom?: boolean } | null)?.liveRoom === true ||
    /^\/(?:app\/)?(?:post|video|newpost)\/(?=[a-f\d]*[a-f])[a-f\d]{24}\/?$/i.test(path) ||
    (/^\/(?:app\/)?(?:posts?|video|newpost)\//i.test(path) && !!drawnLive());
}
