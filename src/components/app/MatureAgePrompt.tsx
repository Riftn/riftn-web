import { lazy, Suspense, useEffect, useState } from 'react';
import { useAuth } from '@/contexts/AuthContext';

const MatureAgeSheet = lazy(() => import('./MatureAgeSheet'));

/** Time on the page before the question, so it never lands on top of the first paint. */
const DWELL_MS = 2_000;

// One question per open, whatever remounts.
let askedThisOpen = false;

/**
 * Asks people who had mature content on before a date of birth was needed.
 * The server switched it off for them and marked the account `matureAgeAsk`;
 * an answer clears the mark, closing the sheet asks again next time.
 */
export function MatureAgePrompt() {
  const { user, isAuthenticated, requiresUsername, walletPhase, patchUser } = useAuth();
  const [open, setOpen] = useState(false);
  // Stays mounted after closing so the sheet can animate out.
  const [shown, setShown] = useState(false);
  const due = isAuthenticated && user?.matureAgeAsk === true && !requiresUsername && walletPhase === 'none';

  useEffect(() => {
    if (!due || askedThisOpen) return;
    const timer = window.setInterval(() => {
      // Something else is up (login, a sheet, a viewer): wait for it to close.
      if (document.hidden || document.querySelector('[role="dialog"], [role="alertdialog"]')) return;
      window.clearInterval(timer);
      askedThisOpen = true;
      setShown(true);
      setOpen(true);
    }, DWELL_MS);
    return () => window.clearInterval(timer);
  }, [due]);

  if (!shown) return null;
  return (
    <Suspense fallback={null}>
      <MatureAgeSheet open={open} onOpenChange={setOpen} returning onAnswered={() => patchUser({ matureAgeAsk: false })} />
    </Suspense>
  );
}
