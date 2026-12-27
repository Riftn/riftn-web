/**
 * The tip drawer, fetched the first time somebody opens it.
 * =========================================================
 *
 * Every post, image and video card mounts a `TipModal` with `open` false, so
 * the drawer and everything it imports sat on the boot path for every visitor.
 * Same approach as `QuotePostModalLazy`: mount nothing until `open` first goes
 * true, then keep it mounted so the close animation survives.
 */
import { Suspense, lazy, useContext, useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { ComponentProps } from 'react';
import { AuthContext } from '@/contexts/AuthContext';
import type { TipModal as TipModalComponent } from './TipModal';

const TipModal = lazy(() => import('./TipModal').then((m) => ({ default: m.TipModal })));

type TipModalProps = ComponentProps<typeof TipModalComponent>;

/**
 * Somebody signed out who presses Tip gets the log in sheet straight away, not
 * after picking an amount and writing a note, and the tip once they are in.
 * It is asked here so that no Tip button in the app can forget it.
 */
export function TipModalLazy(props: TipModalProps) {
  const auth = useContext(AuthContext);
  const askSignIn = props.open && !!auth && !auth.walletAddress && !auth.isLoading;
  const latest = useRef({ props, auth });
  latest.current = { props, auth };
  useLayoutEffect(() => {
    if (!askSignIn) return;
    const { onOpenChange } = latest.current.props;
    onOpenChange(false);
    latest.current.auth?.openLoginModal({ then: () => onOpenChange(true) });
  }, [askSignIn]);

  const [everOpened, setEverOpened] = useState(props.open);
  useEffect(() => {
    if (props.open) setEverOpened(true);
  }, [props.open]);

  if (!everOpened || askSignIn) return null;

  return (
    <Suspense fallback={null}>
      <TipModal {...props} />
    </Suspense>
  );
}
