/**
 * What this side sends on a co-stream link, one kind at a time.
 *
 * Turning the microphone off must not touch the camera, and tapping a button
 * three times quickly must end where the last tap left it. So each call only
 * records what is wanted, one worker brings the link in line with the newest
 * wants, and a kind that has not changed is left alone.
 */
export type LocalKind = 'video' | 'audio';
export type LocalWants = Record<LocalKind, MediaStreamTrack | null>;

interface Published<T> { source: MediaStreamTrack; track: T }

const KINDS: LocalKind[] = ['video', 'audio'];

export function createLocalPublisher<T extends { close: () => void }>(link: {
  create: (kind: LocalKind, source: MediaStreamTrack) => T;
  publish: (track: T) => Promise<unknown>;
  unpublish: (track: T) => Promise<unknown>;
}) {
  const sent: Record<LocalKind, Published<T> | null> = { video: null, audio: null };
  let wants: LocalWants = { video: null, audio: null };
  let working: Promise<void> | null = null;
  let closed = false;

  const usable = (source: MediaStreamTrack | null) => (!closed && source?.readyState === 'live' ? source : null);
  const settled = (kind: LocalKind) => (sent[kind]?.source ?? null) === usable(wants[kind]);

  const drop = async (kind: LocalKind) => {
    const old = sent[kind];
    if (!old) return;
    sent[kind] = null;
    await link.unpublish(old.track).catch(() => undefined);
    try { old.track.close(); } catch { /* already closed */ }
  };

  const work = async () => {
    for (let kind = KINDS.find((k) => !settled(k)); kind; kind = KINDS.find((k) => !settled(k))) {
      await drop(kind);
      const source = usable(wants[kind]);
      if (!source) continue;
      const track = link.create(kind, source);
      try {
        await link.publish(track);
        sent[kind] = { source, track };
      } catch (error) {
        try { track.close(); } catch { /* already closed */ }
        // Given up on, unless something else has been asked for meanwhile.
        if (wants[kind] === source) {
          wants = { ...wants, [kind]: null };
          throw error;
        }
      }
    }
  };

  const run = (): Promise<void> => {
    if (!working) working = work().finally(() => { working = null; });
    return working;
  };

  return {
    /** Resolves once the link carries the newest wants. */
    set(next: LocalWants): Promise<void> {
      wants = next;
      return run();
    },
    async close(): Promise<void> {
      closed = true;
      await working?.catch(() => undefined);
      await run();
    },
  };
}
