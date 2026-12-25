/**
 * WalletConnect brings its own pop-up, `<w3m-modal>`, and hangs it on the page
 * beside whatever is open. The sign-in sheet treats everything beside it as
 * "outside": it takes the focus back, stops the list from scrolling, and
 * closes on the first tap. While the sheet is open, what happens inside the
 * WalletConnect pop-up stays inside it.
 *
 * The listeners sit on `body`: after the pop-up's own handlers, before the
 * sheet's, which are on `document`. Its layer is in `login-stack.css`.
 */
const KEPT_INSIDE = ['pointerdown', 'mousedown', 'click', 'touchstart', 'touchmove', 'wheel', 'focusin', 'focusout'] as const;

const inWalletConnect = (target: EventTarget | null) =>
  target instanceof Element && !!target.closest('w3m-modal, wcm-modal');

export function keepWalletConnectUsable(): () => void {
  const keep = (event: Event) => {
    const goingTo = event.type === 'focusout' ? (event as FocusEvent).relatedTarget : null;
    if (inWalletConnect(event.target) || inWalletConnect(goingTo)) event.stopPropagation();
  };
  KEPT_INSIDE.forEach((type) => document.body.addEventListener(type, keep, { passive: true }));
  return () => KEPT_INSIDE.forEach((type) => document.body.removeEventListener(type, keep));
}
