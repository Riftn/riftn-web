import React, { Suspense, useEffect, useState } from 'react';
import { useAskStore } from '@/lib/ask';

const AskDialog = React.lazy(() => import('./AskDialog'));

/** Mounted once at the App root. The dialog itself loads with the first question. */
export function AskHost() {
  const asked = useAskStore(state => state.questions.length > 0);
  const [wanted, setWanted] = useState(asked);
  useEffect(() => {
    useAskStore.setState(state => ({ hosts: state.hosts + 1 }));
    return () => useAskStore.setState(state => ({ hosts: state.hosts - 1 }));
  }, []);
  useEffect(() => {
    if (asked) setWanted(true);
  }, [asked]);
  if (!wanted) return null;
  return <Suspense fallback={null}><AskDialog /></Suspense>;
}
