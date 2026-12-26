type Transport = 'native_hls' | 'hls' | 'webrtc';
type Details = { transport: Transport; reason: string; httpStatus?: number };
type Outcome = 'interrupted' | 'recovered' | 'unresolved';
type Report = (event: Outcome, data: Details & {
  hadProgress: boolean;
  elapsedMs: number;
  interruptionMs: number;
  attempts: number;
}) => void;

// One report per interruption and one outcome, even if a single bad segment
// causes hundreds of player events. Keep this across transport changes.
export function liveIncidents(report: Report) {
  const opened = Date.now();
  let started = false;
  let incident: { at: number; details: Details; attempts: number } | undefined;
  const emit = (event: Outcome) => {
    if (!incident) return;
    const now = Date.now();
    report(event, {
      ...incident.details,
      attempts: incident.attempts,
      hadProgress: started,
      elapsedMs: now - opened,
      interruptionMs: now - incident.at,
    });
  };
  return {
    interrupt(details: Details) {
      if (incident) {
        incident.attempts++;
        return;
      }
      incident = { at: Date.now(), details, attempts: 1 };
      emit('interrupted');
    },
    progress() {
      emit('recovered');
      incident = undefined;
      started = true;
    },
    close() {
      emit('unresolved');
      incident = undefined;
    },
  };
}

// A streamer whose connection drops is usually back within seconds. Keep
// asking every two seconds for the first half minute, so viewers return as
// soon as the stream does, and only then slow down.
export const retryDelay = (failures: number) =>
  failures < 14 ? Math.min(500 * 2 ** failures, 2000) : 8000;

// The player can signal a fatal error, a stall and an ended event in the
// same turn. Keep one retry and discard it if the picture starts moving.
export function liveRetry(allowed: () => boolean) {
  let timer: ReturnType<typeof setTimeout> | undefined;
  let pending: (() => void) | undefined;
  let failures = 0;
  const cancel = () => {
    clearTimeout(timer);
    timer = undefined;
    pending = undefined;
  };
  const run = () => {
    const retry = pending;
    cancel();
    if (retry && allowed()) retry();
  };
  return {
    get pending() { return !!pending; },
    get failures() { return failures; },
    schedule(retry: () => void, delay = retryDelay(failures)) {
      if (pending) return;
      failures++;
      pending = retry;
      timer = setTimeout(run, delay);
    },
    progress() {
      failures = 0;
      cancel();
    },
    run,
    cancel,
  };
}

export function limitLiveWarnings() {
  const last = new Map<string, number>();
  return (detail: string) => {
    const now = Date.now();
    const previous = last.get(detail);
    if (previous != null && now - previous < 30_000) return false;
    last.set(detail, now);
    return true;
  };
}
