/**
 * A guest's camera and microphone.
 *
 * Each is asked for on its own, so someone with no camera can still talk, and
 * turning the camera off really releases it (the light goes out). The
 * microphone is only silenced: asking for it again can prompt on some phones.
 */
export type DeviceKind = 'video' | 'audio';

const CONSTRAINTS: Record<DeviceKind, MediaStreamConstraints> = {
  video: { video: { width: { ideal: 1280 }, height: { ideal: 720 }, facingMode: 'user' } },
  audio: { audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } },
};

export interface GuestDevices {
  /** Both at once, for the first prompt; whatever is missing stays off. */
  open: () => Promise<void>;
  set: (kind: DeviceKind, on: boolean) => Promise<void>;
  isOn: (kind: DeviceKind) => boolean;
  /** The live track while that kind is on. */
  track: (kind: DeviceKind) => MediaStreamTrack | null;
  close: () => void;
}

export function createGuestDevices(
  getUserMedia: (constraints: MediaStreamConstraints) => Promise<MediaStream>,
  onChange: () => void,
): GuestDevices {
  const tracks: Record<DeviceKind, MediaStreamTrack | null> = { video: null, audio: null };
  const wanted: Record<DeviceKind, boolean> = { video: false, audio: false };
  const asking: Record<DeviceKind, Promise<void> | null> = { video: null, audio: null };
  let closed = false;

  const live = (kind: DeviceKind) => (tracks[kind]?.readyState === 'live' ? tracks[kind] : null);

  const adopt = (kind: DeviceKind, track: MediaStreamTrack | undefined) => {
    if (!track) return;
    // Turned off again, or left, while the browser was still asking.
    if (closed || (kind === 'video' && !wanted.video)) { track.stop(); return; }
    tracks[kind]?.stop();
    tracks[kind] = track;
    track.enabled = wanted[kind];
    // Unplugged, or taken by a phone call: the button must say so.
    track.addEventListener('ended', () => {
      if (tracks[kind] !== track) return;
      tracks[kind] = null;
      wanted[kind] = false;
      onChange();
    });
  };

  const ask = (kind: DeviceKind): Promise<void> => {
    asking[kind] ??= getUserMedia(CONSTRAINTS[kind])
      .then((media) => adopt(kind, media.getTracks()[0]))
      .catch((error) => { wanted[kind] = false; throw error; })
      .finally(() => { asking[kind] = null; onChange(); });
    return asking[kind]!;
  };

  const set = async (kind: DeviceKind, on: boolean) => {
    wanted[kind] = on;
    const track = live(kind);
    if (track) {
      if (kind === 'audio') track.enabled = on;
      else if (!on) { tracks.video = null; track.stop(); }
    }
    onChange();
    if (on && !live(kind)) {
      await ask(kind);
      // Off and on again while the last ask was still open.
      if (wanted[kind] && !closed && !live(kind)) await ask(kind);
    }
  };

  return {
    async open() {
      wanted.video = true;
      wanted.audio = true;
      try {
        const media = await getUserMedia({ ...CONSTRAINTS.video, ...CONSTRAINTS.audio });
        adopt('video', media.getVideoTracks()[0]);
        adopt('audio', media.getAudioTracks()[0]);
        onChange();
      } catch {
        if (closed) return;
        const results = await Promise.allSettled([ask('audio'), ask('video')]);
        const failed = results.every((r) => r.status === 'rejected');
        if (failed && !closed) throw (results[0] as PromiseRejectedResult).reason;
      }
    },
    set,
    isOn: (kind) => wanted[kind],
    track: (kind) => (wanted[kind] ? live(kind) : null),
    close() {
      closed = true;
      (['video', 'audio'] as const).forEach((kind) => {
        const track = tracks[kind];
        tracks[kind] = null;
        track?.stop();
      });
    },
  };
}
