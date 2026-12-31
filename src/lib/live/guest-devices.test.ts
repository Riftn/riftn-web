import { describe, expect, it, vi } from 'vitest';
import { createGuestDevices } from './guest-devices';

function track(kind: string) {
  const t = Object.assign(new EventTarget(), {
    kind, enabled: true, readyState: 'live', stop: vi.fn(() => { t.readyState = 'ended'; }),
  });
  return t as unknown as MediaStreamTrack & { stop: ReturnType<typeof vi.fn> };
}
function stream(c: MediaStreamConstraints) {
  const all = [...(c.video ? [track('video')] : []), ...(c.audio ? [track('audio')] : [])];
  return {
    getTracks: () => all,
    getVideoTracks: () => all.filter((t) => t.kind === 'video'),
    getAudioTracks: () => all.filter((t) => t.kind === 'audio'),
  } as unknown as MediaStream;
}

describe('createGuestDevices', () => {
  it('opens nothing until the guest turns something on', async () => {
    const ask = vi.fn(async (c: MediaStreamConstraints) => stream(c));
    const devices = createGuestDevices(ask, vi.fn());
    expect(ask).not.toHaveBeenCalled();
    expect(devices.isOn('audio') || devices.isOn('video')).toBe(false);
    await devices.set('audio', true);
    expect(ask).toHaveBeenCalledTimes(1);
    expect(devices.isOn('video')).toBe(false);
  });

  it('lets a guest without a camera in with just a microphone', async () => {
    const devices = createGuestDevices(async (c) => {
      if (c.video) throw new DOMException('none', 'NotFoundError');
      return stream(c);
    }, vi.fn());
    await devices.set('audio', true);
    await expect(devices.set('video', true)).rejects.toThrow();
    expect(devices.track('audio')).not.toBeNull();
    expect(devices.isOn('video')).toBe(false);
  });

  it('releases the camera when it is turned off and gets it back when on', async () => {
    const devices = createGuestDevices(async (c) => stream(c), vi.fn());
    await Promise.all([devices.set('audio', true), devices.set('video', true)]);
    const first = devices.track('video')!;
    await devices.set('video', false);
    expect(first.stop).toHaveBeenCalled();
    expect(devices.track('video')).toBeNull();
    await devices.set('video', true);
    expect(devices.track('video')?.readyState).toBe('live');
  });

  it('does not leave the camera running when it is turned off while still starting', async () => {
    let give = (_: MediaStream) => {};
    const devices = createGuestDevices(() => new Promise((r) => { give = r; }), vi.fn());
    const starting = devices.set('video', true);
    await devices.set('video', false);
    const late = stream({ video: true });
    give(late);
    await starting;
    expect(late.getTracks()[0].readyState).toBe('ended');
    expect(devices.track('video')).toBeNull();
  });

  it('keeps the same microphone through mute and unmute', async () => {
    const ask = vi.fn(async (c: MediaStreamConstraints) => stream(c));
    const devices = createGuestDevices(ask, vi.fn());
    await Promise.all([devices.set('audio', true), devices.set('video', true)]);
    const mic = devices.track('audio');
    await devices.set('audio', false);
    expect(mic!.enabled).toBe(false);
    expect(devices.track('audio')).toBeNull();
    await devices.set('audio', true);
    expect(devices.track('audio')).toBe(mic);
    expect(ask).toHaveBeenCalledTimes(2);
  });
});
