import { useCallback, useContext, useEffect, useRef, useState } from 'react';
import { CachedPageActiveContext } from '@/contexts/CachedPageActiveContext';

export type AutoSaveStatus = 'idle' | 'saving' | 'saved' | 'error';

/** Typing waits this long after the last key before saving. */
export const AUTO_SAVE_TYPING_MS = 5000;

/**
 * Saves a form on its own. `pendingKey` describes what would be saved right
 * now (null when nothing is waiting); whenever it changes a save is queued
 * after `delay` ms, so typing keeps pushing it back and a pick (delay 0) goes
 * at once. The same key is never sent twice in a row, so a value the server
 * quietly keeps as it was cannot loop. Anything still waiting is sent when the
 * page is hidden, left (cached pages stay mounted, so that counts) or closed.
 */
export function useAutoSave({
  pendingKey,
  delay,
  save,
}: {
  pendingKey: string | null;
  delay: number;
  save: () => Promise<boolean>;
}) {
  const [status, setStatus] = useState<AutoSaveStatus>('idle');
  const saveRef = useRef(save);
  saveRef.current = save;
  const keyRef = useRef(pendingKey);
  keyRef.current = pendingKey;
  const delayRef = useRef(delay);
  delayRef.current = delay;
  const lastSentRef = useRef<string | null>(null);
  const timerRef = useRef<number | null>(null);
  const inFlightRef = useRef(false);
  const againRef = useRef(false);

  const clearTimer = () => {
    if (timerRef.current != null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  };

  const run = useCallback(async () => {
    clearTimer();
    const key = keyRef.current;
    if (key == null || key === lastSentRef.current) return;
    if (inFlightRef.current) {
      againRef.current = true;
      return;
    }
    inFlightRef.current = true;
    lastSentRef.current = key;
    setStatus('saving');
    let ok = false;
    try {
      ok = await saveRef.current();
    } catch {
      ok = false;
    }
    inFlightRef.current = false;
    if (!ok) {
      // Let the same values go again on the next change or a Retry.
      lastSentRef.current = null;
      setStatus('error');
      return;
    }
    setStatus('saved');
    if (againRef.current) {
      againRef.current = false;
      timerRef.current = window.setTimeout(() => void run(), AUTO_SAVE_TYPING_MS);
    }
  }, []);

  useEffect(() => {
    if (pendingKey == null || pendingKey === lastSentRef.current) {
      clearTimer();
      return;
    }
    if (inFlightRef.current) {
      againRef.current = true;
      return;
    }
    clearTimer();
    timerRef.current = window.setTimeout(() => void run(), delayRef.current);
  }, [pendingKey, run]);

  const flush = useCallback(() => {
    if (keyRef.current != null && keyRef.current !== lastSentRef.current) void run();
  }, [run]);

  // Leaving: a hidden cached page, a hidden tab, closing the tab, unmounting.
  const active = useContext(CachedPageActiveContext);
  useEffect(() => {
    if (!active) flush();
  }, [active, flush]);
  useEffect(() => {
    const onHide = () => {
      if (document.visibilityState === 'hidden') flush();
    };
    document.addEventListener('visibilitychange', onHide);
    window.addEventListener('pagehide', flush);
    return () => {
      document.removeEventListener('visibilitychange', onHide);
      window.removeEventListener('pagehide', flush);
      flush();
      clearTimer();
    };
  }, [flush]);

  return { status, flush, retry: flush };
}
