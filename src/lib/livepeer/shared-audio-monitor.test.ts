import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createSharedAudioMonitor } from './shared-audio-monitor';

const players: Array<{ volume: number; muted: boolean; srcObject: unknown; play: () => Promise<void>; pause: () => void }> = [];

function sound(suppressed: boolean) {
  return { readyState: 'live', getSettings: () => ({ suppressLocalAudioPlayback: suppressed }) } as unknown as MediaStreamTrack;
}

describe('shared audio monitor', () => {
  beforeEach(() => {
    players.length = 0;
    localStorage.clear();
    vi.stubGlobal('MediaStream', class { constructor(readonly tracks: unknown[]) {} });
    vi.stubGlobal('Audio', class {
      volume = 1;
      muted = false;
      srcObject: unknown = null;
      play = vi.fn().mockResolvedValue(undefined);
      pause = vi.fn();
      constructor() { players.push(this); }
    });
  });
  afterEach(() => vi.unstubAllGlobals());

  it('plays a shared tab at the mixer level and stops with the share', () => {
    const monitor = createSharedAudioMonitor();
    monitor.setLevel(0.3, false);
    monitor.setTrack(sound(true));
    expect(players[0].volume).toBe(0.3);
    monitor.setLevel(2, false);
    expect(players[0].volume).toBe(1);
    monitor.setLevel(0.5, true);
    expect(players[0].muted).toBe(true);
    monitor.setTrack(null);
    expect(players[0].srcObject).toBeNull();
  });

  it('plays nothing for a share its own app is still playing', () => {
    createSharedAudioMonitor().setTrack(sound(false));
    expect(players).toHaveLength(0);
  });

  it('goes quiet here without another trip to the picker', () => {
    const monitor = createSharedAudioMonitor();
    monitor.setTrack(sound(true));
    monitor.setHear(false);
    expect(players[0].muted).toBe(true);
    monitor.setHear(true);
    expect(players[0].muted).toBe(false);
  });
});
