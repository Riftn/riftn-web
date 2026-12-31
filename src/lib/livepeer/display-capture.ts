/**
 * Screen picker for going live
 * ============================
 * One place that opens the browser's share picker for a broadcast, used by
 * the Go Live sheet (share from the start) and by the broadcaster's own
 * share button (switch to the screen mid-live).
 *
 * Two things differ from a bare getDisplayMedia call:
 *
 * - Riftn stays in front after the pick. Chrome's default is to jump to the
 *   shared window, which for a window share means another app covers Riftn
 *   while the stream is still being set up (minting, wallet prompt, server
 *   hand-off). The creator then never sees the live finish opening. Keeping
 *   focus here lets them watch it go live and switch over when ready.
 * - A shared window or whole screen is treated as moving video (a game, a
 *   player), not a page of text. Chrome's default for screen captures keeps
 *   every pixel sharp and drops frames instead, which on a game reads as a
 *   stuttering, glitchy picture. Tabs get the same treatment: on a live a
 *   shared tab is usually a video or music player.
 * - Shared sound is music, not a voice call. Asked for plainly, the browser
 *   runs the tab's or system's sound through its call processing (echo
 *   cancelling, noise removal, automatic gain), which strips the bass out of
 *   a song and pumps its volume. It is taken untouched, in stereo.
 */

import type { TFunction } from 'i18next';

export type DisplaySurface = 'browser' | 'window' | 'monitor' | 'unknown';

/** Phones have no screen capture for a website at all. */
export const canShareScreen =
  typeof navigator !== 'undefined' && typeof navigator.mediaDevices?.getDisplayMedia === 'function';

/** What the broadcaster asks for: 1080p keeps text legible. */
export const SCREEN_CONSTRAINTS: MediaTrackConstraints = {
  width: { ideal: 1920 },
  height: { ideal: 1080 },
  frameRate: { ideal: 30 },
};

const MIN_DISPLAY_FRAME_RATE = 5;

interface CaptureControllerLike {
  setFocusBehavior?: (behavior: 'focus-captured-surface' | 'no-focus-change') => void;
}

/** What the creator picked: a tab, a window or a whole screen. */
export function displaySurfaceOf(track: MediaStreamTrack | null | undefined): DisplaySurface {
  const surface = (track?.getSettings?.() as { displaySurface?: string } | undefined)?.displaySurface;
  return surface === 'browser' || surface === 'window' || surface === 'monitor' ? surface : 'unknown';
}

/**
 * A share on a live carries games and video (a tab is most often a player):
 * keep the frame rate and let sharpness give under pressure. The browser's
 * text-friendly default drops frames instead, which glitches on every scene
 * change.
 */
export function tuneDisplayTrack(track: MediaStreamTrack | null | undefined): void {
  if (!track) return;
  try {
    track.contentHint = 'motion';
  } catch {
    /* read-only on older engines */
  }
}

/** Shared sound exactly as it plays: no call processing, both channels. */
export const SHARED_AUDIO_CONSTRAINTS: MediaTrackConstraints = {
  echoCancellation: false,
  noiseSuppression: false,
  autoGainControl: false,
  channelCount: { ideal: 2 },
};

/**
 * "Hear shared sound on this computer". A shared tab is captured with its own
 * speakers off (Chromium's suppressLocalAudioPlayback) and played back by
 * shared-audio-monitor, so the creator can lower it or turn it off here.
 * Muting the tab itself would silence the live too.
 */
const HEAR_SHARED_KEY = 'riftn.live.hearSharedAudio';

export function canSilenceSharedAudioLocally(): boolean {
  try {
    const supported = navigator.mediaDevices?.getSupportedConstraints?.() as Record<string, boolean> | undefined;
    return !!supported?.suppressLocalAudioPlayback;
  } catch {
    return false;
  }
}

export function hearSharedAudioLocally(): boolean {
  try {
    return globalThis.localStorage?.getItem(HEAR_SHARED_KEY) !== '0';
  } catch {
    return true;
  }
}

export function setHearSharedAudioLocally(hear: boolean): void {
  try {
    globalThis.localStorage?.setItem(HEAR_SHARED_KEY, hear ? '1' : '0');
  } catch {
    /* Private mode may prevent saving the choice. */
  }
}

function sharedAudioConstraints(quiet: boolean): MediaTrackConstraints {
  if (!canSilenceSharedAudioLocally()) return SHARED_AUDIO_CONSTRAINTS;
  return { ...SHARED_AUDIO_CONSTRAINTS, suppressLocalAudioPlayback: quiet } as MediaTrackConstraints;
}

export function isSharedTabAudioSuppressed(audio: MediaStreamTrack): boolean {
  const settings: MediaTrackSettings & { suppressLocalAudioPlayback?: boolean } = audio.getSettings();
  return settings.suppressLocalAudioPlayback === true;
}

/** Web Audio destinations create fresh tracks without their inputs' music hint. */
export function tuneDisplayAudio(track: MediaStreamTrack | null | undefined, music = true): void {
  if (!track) return;
  try {
    track.contentHint = music ? 'music' : '';
  } catch {
    /* read-only on older engines */
  }
}

/** Safari shares a screen or a window without sound and has no setting for it. */
export function browserSharesSound(): boolean {
  const ua = navigator.userAgent;
  return !/Safari\//.test(ua) || /Chrome|Chromium|Edg/.test(ua);
}

/** What to tell a creator whose share came back without sound. */
export function noSoundMessage(t: TFunction): string {
  return browserSharesSound()
    ? t('goLive.shareNoSound', { defaultValue: "No sound is being shared. To add it, share again and turn on sound in your browser's window, or share the tab that is playing." })
    : t('goLive.shareNoSoundSafari', { defaultValue: 'Safari shares no sound. To share it, go live from Chrome.' });
}

/**
 * Opens the share picker. Must be called straight from a click (the picker
 * needs the click's user activation), before any other await.
 */
export async function requestDisplayCapture(
  video: MediaTrackConstraints,
  /**
   * `preferCurrentTab`: the arcade streams the game in this very tab, so the
   * picker offers it first (Chrome shows a one-step "share this tab" prompt)
   * and this tab is allowed at all.
   */
  extra?: { preferCurrentTab?: boolean },
): Promise<MediaStream> {
  const Controller = (globalThis as { CaptureController?: new () => CaptureControllerLike })
    .CaptureController;
  let controller: CaptureControllerLike | undefined;
  if (typeof Controller === 'function') {
    try {
      controller = new Controller();
      // Allowed before the picker opens; browsers without it keep their default.
      controller.setFocusBehavior?.('no-focus-change');
    } catch {
      controller = undefined;
    }
  }

  const options = {
    video,
    // A game shares this very tab: its sound must keep playing here, and
    // playing a copy of it in the same tab would echo into the live.
    audio: sharedAudioConstraints(!extra?.preferCurrentTab),
    // Sharing the Riftn tab itself only shows the stream inside the stream,
    // except from a game, where this tab IS the picture.
    selfBrowserSurface: extra?.preferCurrentTab ? ('include' as const) : ('exclude' as const),
    ...(extra?.preferCurrentTab ? { preferCurrentTab: true } : {}),
    // Lets the creator switch to another tab from Chrome's sharing bar
    // without ending the share.
    surfaceSwitching: 'include' as const,
    systemAudio: 'include' as const,
    // Without it the picker offers no sound for a shared window.
    windowAudio: 'window' as const,
    ...(controller ? { controller } : {}),
  };

  let stream: MediaStream;
  try {
    stream = await navigator.mediaDevices.getDisplayMedia(options);
  } catch (error) {
    // A browser that rejects the sound settings still gets its share.
    if ((error as { name?: string } | null)?.name !== 'OverconstrainedError' && !(error instanceof TypeError)) throw error;
    stream = await navigator.mediaDevices.getDisplayMedia({ ...options, audio: true });
  }
  const track = stream.getVideoTracks()[0];
  tuneDisplayTrack(track);
  if (track?.applyConstraints) {
    // Chromium uses the minimum to refresh a screencast during gaps in new
    // frames. Set it on the selected track: the picker itself rejects min.
    const frameRate = typeof video.frameRate === 'number' ? { ideal: video.frameRate } : video.frameRate;
    try {
      await track.applyConstraints({ ...video, frameRate: { min: MIN_DISPLAY_FRAME_RATE, ...frameRate } });
    } catch {
      // Keep the original capture if the browser cannot meet the minimum.
    }
  }
  const audio = stream.getAudioTracks?.()[0] ?? null;
  tuneDisplayAudio(audio);
  return stream;
}

/**
 * The sound of another tab on its own, so music can play from one tab while
 * viewers see a different one. The tab keeps playing out loud here. Browsers
 * only hand out sound together with a picture, so the picture is let go of.
 * Null when the creator picked something without sound.
 */
export async function requestTabMusic(): Promise<MediaStreamTrack | null> {
  const stream = await navigator.mediaDevices.getDisplayMedia({
    video: { displaySurface: 'browser', frameRate: 1 },
    audio: SHARED_AUDIO_CONSTRAINTS,
    selfBrowserSurface: 'exclude',
    systemAudio: 'include',
    windowAudio: 'window',
  } as DisplayMediaStreamOptions);
  stream.getVideoTracks().forEach((track) => track.stop());
  const audio = stream.getAudioTracks()[0] ?? null;
  tuneDisplayAudio(audio);
  return audio;
}
