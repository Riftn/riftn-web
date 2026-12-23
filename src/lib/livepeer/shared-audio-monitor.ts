import { hearSharedAudioLocally, isSharedTabAudioSuppressed, setHearSharedAudioLocally } from './display-capture';

export interface SharedAudioMonitor {
  /** The share's sound, or null when the share is over. */
  setTrack: (track: MediaStreamTrack | null) => void;
  /** The mixer's level for the share. */
  setLevel: (volume: number, muted: boolean) => void;
  /** "Hear shared tab on this computer". Remembered for next time. */
  setHear: (hear: boolean) => void;
}

/**
 * Plays a shared tab back to the creator at the level they set in the mixer.
 *
 * The browser keeps the tab itself quiet while it is shared (it would always
 * play at full volume), so lowering the game in the mixer is heard by the
 * creator as well as by viewers. A shared window or whole screen still plays
 * through its own app, so nothing is played here for those.
 */
export function createSharedAudioMonitor(): SharedAudioMonitor {
  let player: HTMLAudioElement | null = null;
  let hear = hearSharedAudioLocally();
  let volume = 1;
  let muted = false;

  const apply = () => {
    if (!player) return;
    // Boosting past 100% is for viewers; a media element cannot go louder.
    player.volume = Math.min(1, Math.max(0, volume));
    player.muted = muted || !hear;
  };

  return {
    setTrack: (track) => {
      if (player) {
        player.pause();
        player.srcObject = null;
        player = null;
      }
      if (!track || track.readyState !== 'live' || !isSharedTabAudioSuppressed(track)) return;
      player = new Audio();
      player.srcObject = new MediaStream([track]);
      apply();
      void player.play().catch(() => undefined);
    },
    setLevel: (nextVolume, nextMuted) => {
      volume = nextVolume;
      muted = nextMuted;
      apply();
    },
    setHear: (next) => {
      hear = next;
      setHearSharedAudioLocally(next);
      apply();
    },
  };
}
