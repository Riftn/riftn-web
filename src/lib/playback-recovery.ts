export type PlaybackPhase = 'idle' | 'loading' | 'playing' | 'retrying' | 'failed' | 'blocked';
type Options = {
  allowed: () => boolean;
  play: (reload: boolean, stillAllowed: () => boolean) => void | Promise<void>;
  pause: () => void;
  changed: (phase: PlaybackPhase) => void;
  report: (event: string, detail: Record<string, unknown>) => void;
  timeoutMs?: number;
  /**
   * The device is offline right now. A stall or error then waits for the
   * network (spinner, no "unavailable" screen, no retry spent) and `online()`
   * picks it up again where it stopped.
   */
  offline?: () => boolean;
  /** Bytes are still coming in. A long recording's index alone is many MB: slow is not broken. */
  downloading?: () => boolean;
};

/** The longest a source that is still downloading may take before it counts as stuck. */
const MAX_DOWNLOAD_MS = 60_000;
/** Interrupted play() calls answered by asking again before one counts as a failure. */
const MAX_INTERRUPTED_PLAYS = 3;

/** One reload per play intent. Leaving, pausing or changing source invalidates it. */
export function createPlaybackRecovery(options: Options) {
  let phase: PlaybackPhase = 'idle';
  let wanted = false;
  let generation = 0;
  let retries = 0;
  let startedAt = 0;
  let waitingSince = 0;
  let replacing = false;
  let recoveryReported = false;
  let interrupted = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;
  /** A failure arrived while offline: waiting for the network, not failed. */
  let waitingForNetwork = false;
  const clear = () => { clearTimeout(timer); timer = undefined; };
  const allowed = () => wanted && options.allowed();
  const change = (next: PlaybackPhase) => {
    if (phase === next) return;
    phase = next;
    options.changed(next);
  };
  const report = (event: string, reason?: string) => options.report(event, {
    reason, retries, elapsedMs: Date.now() - startedAt,
  });
  const stop = () => {
    wanted = false;
    waitingForNetwork = false;
    generation++;
    replacing = false;
    clear();
    change('idle');
  };
  const arm = (again = false) => {
    if (timer || !allowed()) return;
    if (!again) waitingSince = Date.now();
    timer = setTimeout(() => {
      timer = undefined;
      if (options.downloading?.() && Date.now() - waitingSince < MAX_DOWNLOAD_MS) { arm(true); return; }
      fail('timeout');
    }, options.timeoutMs ?? 10_000);
  };
  const attempt = (reload: boolean) => {
    const ticket = ++generation;
    replacing = reload;
    const current = () => ticket === generation && allowed();
    arm();
    try {
      Promise.resolve(options.play(reload, current)).then(() => {
        if (ticket === generation) replacing = false;
      }, error => {
        if (!current()) return;
        replacing = false;
        // Browser autoplay policy requires a tap, not another network request.
        if (error?.name === 'NotAllowedError') {
          clear();
          wanted = false;
          change('blocked');
          return;
        }
        // The browser dropped this play() because the element was handed a
        // new source (or paused) straight after it: a ladder attaching, the
        // MP4 taking over from one. Nothing is wrong with the video, so it is
        // asked to play again as it is. Reloading it here restarted the clip
        // and spent the one retry a real stall would need later.
        if (error?.name === 'AbortError' && interrupted < MAX_INTERRUPTED_PLAYS) {
          interrupted++;
          attempt(false);
          return;
        }
        fail(error?.name || 'play-rejected');
      });
    } catch {
      replacing = false;
      fail('play-threw');
    }
  };
  const fail = (reason = 'source-error') => {
    if (!allowed()) { if (wanted) stop(); return; }
    // replace/load can emit the old item's error again while detaching it.
    if (replacing && reason !== 'timeout') return;
    clear();
    if (options.offline?.()) {
      // Keep what is on screen and the spinner; the network coming back
      // (online()) carries on from here.
      waitingForNetwork = true;
      replacing = false;
      change('loading');
      return;
    }
    if (retries === 0) {
      retries++;
      report('retry', reason);
      change('retrying');
      attempt(true);
    } else {
      report('failed', reason);
      wanted = false;
      generation++;
      replacing = false;
      change('failed');
      options.pause();
    }
  };
  const watch = () => {
    if (wanted || !options.allowed()) return;
    wanted = true;
    retries = 0;
    interrupted = 0;
    recoveryReported = false;
    startedAt = Date.now();
    change('loading');
    arm();
  };
  return {
    start() {
      if (!options.allowed()) return false;
      const fresh = !wanted;
      const reload = phase === 'failed';
      watch();
      // Readiness may repeat the original play intent, but must not start a
      // second replacement or reset the retry budget.
      if (fresh || !replacing) attempt(reload);
      return true;
    },
    watch,
    stop,
    fail,
    /** The network is back: a play that was waiting on it carries on. */
    online() {
      if (!waitingForNetwork) return false;
      waitingForNetwork = false;
      if (!allowed()) return false;
      retries = 0;
      change('retrying');
      attempt(true);
      return true;
    },
    get waitingForNetwork() { return waitingForNetwork; },
    waiting() {
      if (!allowed()) return;
      if (phase === 'playing') change('loading');
      arm();
    },
    progress() {
      if (!allowed()) return;
      clear();
      waitingForNetwork = false;
      if (retries && !recoveryReported) { recoveryReported = true; report('recovered'); }
      change('playing');
    },
    get phase() { return phase; },
    get wanted() { return wanted; },
    get replacing() { return replacing; },
  };
}

/** Never include query strings, signed URLs, or arbitrary error messages. */
export function playbackSourceIdentity(source: string): string {
  return source.replace(/[?#].*$/, '').replace(/\/\/[^/@]+@/, '//').slice(0, 240);
}
