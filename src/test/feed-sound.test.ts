import { beforeEach, describe, expect, it, vi } from 'vitest';

async function visit() {
  vi.resetModules();
  const { videoPlaybackManager } = await import('@/lib/video-playback-manager');
  const { openedVideoMuted } = await import('@/lib/video-preferences');
  return { videoPlaybackManager, openedVideoMuted };
}

describe('sound for phone feed clips', () => {
  beforeEach(() => localStorage.clear());

  it('is off on a new visit, and an opened video still has sound', async () => {
    const { videoPlaybackManager, openedVideoMuted } = await visit();
    expect(videoPlaybackManager.feedSound).toBe(false);
    expect(openedVideoMuted()).toBe(false);
  });

  it('stays on for the next clips once turned on, and is off again next visit', async () => {
    const first = await visit();
    first.videoPlaybackManager.setFeedSound(true);
    expect(first.videoPlaybackManager.feedSound).toBe(true);
    expect((await visit()).videoPlaybackManager.feedSound).toBe(false);
  });

  it('goes off when a video is muted anywhere, and only the feed speaker turns it back on', async () => {
    const { videoPlaybackManager } = await visit();
    videoPlaybackManager.setFeedSound(true);
    videoPlaybackManager.globalMuted = true;
    expect(videoPlaybackManager.feedSound).toBe(false);
    videoPlaybackManager.globalMuted = false;
    expect(videoPlaybackManager.feedSound).toBe(false);
  });
});
