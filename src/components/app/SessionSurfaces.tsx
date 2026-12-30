import { Suspense, type ReactNode } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { useRadioPlayer } from '@/hooks/use-radio-player';
import { usePostProcessingStore } from '@/store/postProcessingStore';

// Keep the subscriptions outside the layout. Rendering a lazy child starts
// its import even if that child will immediately return null.
type Props = { children: ReactNode };

export function SignedInSession({ children }: Props) {
  const { isAuthenticated, walletAddress } = useAuth();
  return isAuthenticated && walletAddress ? <Suspense fallback={null}>{children}</Suspense> : null;
}

export function ActiveRadio({ children }: Props) {
  const { currentStation } = useRadioPlayer();
  return currentStation ? <Suspense fallback={null}>{children}</Suspense> : null;
}

export function ActiveUpload({ children }: Props) {
  const hasJob = usePostProcessingStore(state => !!state.job);
  return hasJob ? <Suspense fallback={null}>{children}</Suspense> : null;
}
