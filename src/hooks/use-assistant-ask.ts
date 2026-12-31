import { useEffect, useRef } from 'react';
import { useLocation } from 'react-router-dom';
import { takeAssistantAsk } from '@/lib/assistant-ask';

/** Runs `onAsk` with a question a button handed over, also while the page was open in the background. */
export function useAssistantAsk(onAsk: (prompt: string) => void): void {
  const { key } = useLocation();
  const latest = useRef(onAsk);
  latest.current = onAsk;
  useEffect(() => {
    const ask = takeAssistantAsk();
    if (ask) latest.current(ask);
  }, [key]);
}
