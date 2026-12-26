/** A visual hint only. The post response still controls access and playback. */
export function opensLiveRoom(path: string, state: unknown): boolean {
  return (state as { liveRoom?: boolean } | null)?.liveRoom === true ||
    /^\/(?:app\/)?(?:post|video|newpost)\/(?=[a-f\d]*[a-f])[a-f\d]{24}\/?$/i.test(path);
}
