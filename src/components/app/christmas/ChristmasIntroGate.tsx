import { Suspense, useEffect, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useAnimations } from '@/contexts/AnimationsContext';
import { useAuth } from '@/contexts/AuthContext';
import { useDeHubProfile } from '@/hooks/use-dehub-profile';
import { updateProfile } from '@/lib/api/dehub';
import {
  christmasIntroSeenCustoms,
  christmasIntroSeenHere,
  christmasIntroSeenOnAccount,
  claimChristmasIntro,
  holdChristmasIntroForNewVisitor,
  markChristmasIntroSeen,
} from '@/lib/christmas-intro';
import ChristmasIntro from './ChristmasIntro';
import { wrapUpInApp } from '@/lib/year-wrap';

/** The account answered "seen" this soon after the start: stop it. */
const LATE_STOP_MS = 1500;

/**
 * December only: decides once per page load whether the snowy intro plays
 * (once per person, switched on, motion allowed). Only then load the scene.
 *
 * Decides from this device straight away, never waiting for the account.
 * When the account says it was already seen elsewhere, it is skipped, or
 * stopped if it only just started. A play here is written to the account
 * once the person is signed in, so their other devices skip it.
 */
export function ChristmasIntroGate() {
  const { animationsEnabled } = useAnimations();
  const { walletAddress, isAuthenticated } = useAuth();
  const signedIn = !!walletAddress && isAuthenticated;
  const { data: profile, isFetched } = useDeHubProfile({
    userId: walletAddress || undefined,
    enabled: signedIn,
  });
  const queryClient = useQueryClient();
  const customs = signedIn ? (profile?.customs as Record<string, unknown> | undefined) : undefined;

  const [play, setPlay] = useState(() => {
    if (typeof window === 'undefined' || !animationsEnabled) return false;
    if (/^\/arcade\/santa-dash\/?$/i.test(window.location.pathname)) return false;
    if (navigator.webdriver || wrapUpInApp()) return false;
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return false;
    // Not inside someone else's page (embeds, previews).
    try { if (window.self !== window.top) return false; } catch { return false; }
    if (holdChristmasIntroForNewVisitor()) return false;
    return claimChristmasIntro(new Date(), customs);
  });
  const startedAt = useRef(play ? Date.now() : 0);
  const savedFor = useRef<string | null>(null);

  useEffect(() => {
    if (!signedIn || !walletAddress || !isFetched || !profile) return;
    if (christmasIntroSeenOnAccount(customs)) {
      markChristmasIntroSeen();
      // Seen on another device (not our own write echoing back): stop a fresh start.
      if (play && savedFor.current !== walletAddress && Date.now() - startedAt.current < LATE_STOP_MS) setPlay(false);
      return;
    }
    if (savedFor.current === walletAddress || !christmasIntroSeenHere()) return;
    savedFor.current = walletAddress;
    // The backend replaces customs whole: spread over the latest copy.
    const next = { ...(customs ?? {}), ...christmasIntroSeenCustoms() } as Record<string, string | number | boolean>;
    updateProfile({ customs: next })
      .then(() => queryClient.invalidateQueries({ queryKey: ['dehub-profile'] }))
      .catch(() => { savedFor.current = null; });
  }, [signedIn, walletAddress, isFetched, profile, customs, play, queryClient]);

  if (!play) return null;
  return (
    <Suspense fallback={null}>
      <ChristmasIntro onDone={() => setPlay(false)} />
    </Suspense>
  );
}
