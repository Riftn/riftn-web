import { useEffect, useReducer, useRef, useState, type ComponentType, type ReactNode } from 'react';
import { quietly } from '@/lib/lazy-with-retry';

const RETRY_MS = 1500;
/** After this many quiet tries a file that is still missing is handled like any other missing file. */
const QUIET_TRIES = 3;

interface LoadOnUseOptions<P> {
  /** Whether these props put the part to use. Without it, being drawn is use. */
  used?: (props: P) => boolean;
  /** Drawn while the part is on its way. */
  waiting?: ReactNode;
  /** A sheet: drawn closed for one frame first, so it slides in the first time too. */
  closed?: Partial<P>;
}

export type LoadOnUse<P> = ((props: P) => ReactNode) & { preload: () => Promise<void> };

/**
 * A part of the composer that most posts never touch, fetched the first time it
 * is used. It stays on the page after that, so it keeps its state and closes
 * with its own movement.
 *
 * Unlike React.lazy, a part that can't be fetched never takes the composer down
 * with it: what was made so far stays, and the part is asked for again.
 */
export function loadOnUse<P extends object>(
  load: () => Promise<ComponentType<P>>,
  { used = () => true, waiting = null, closed }: LoadOnUseOptions<P> = {},
): LoadOnUse<P> {
  let Part: ComponentType<P> | null = null;
  let loading: Promise<void> | null = null;
  const fetchPart = (ask: () => Promise<ComponentType<P>>) => {
    loading ??= ask().then(
      (part) => { Part = part; },
      (error: unknown) => { loading = null; throw error; },
    );
    return loading;
  };
  const preload = () => fetchPart(() => quietly(load));

  function OnUse(props: P) {
    const [, redraw] = useReducer((n: number) => n + 1, 0);
    const wanted = useRef(false);
    wanted.current ||= used(props);
    const missing = wanted.current && !Part;
    const ready = wanted.current && !!Part;
    const [settled, setSettled] = useState(false);

    useEffect(() => {
      if (!missing) return;
      let timer: ReturnType<typeof setTimeout> | undefined;
      let gone = false;
      let tries = 0;
      const ask = () => {
        (++tries > QUIET_TRIES ? fetchPart(load) : preload()).then(
          () => { if (!gone) redraw(); },
          () => { if (!gone) timer = setTimeout(ask, RETRY_MS); },
        );
      };
      ask();
      return () => { gone = true; clearTimeout(timer); };
    }, [missing]);

    useEffect(() => { if (ready) setSettled(true); }, [ready]);

    if (!wanted.current) return null;
    if (!Part) return waiting;
    return <Part {...props} {...(closed && !settled ? closed : null)} />;
  }
  OnUse.preload = preload;
  return OnUse;
}
