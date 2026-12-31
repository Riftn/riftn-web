import { useCallback, useRef } from 'react';

const CONTROL = 'input, textarea, select, [contenteditable]:not([contenteditable="false"]), [role="slider"], [data-reorder-dragging="true"]';

/** A finger drifts a few pixels during a tap. Less than this stays a tap, so the X still closes. */
const SLIP = 8;

/** A sideways slider can opt in to downward pulls with `data-drawer-pull`. */
function onControl(target: Element) {
  const control = target.closest(CONTROL);
  return !!control && !control.hasAttribute('data-drawer-pull');
}

function scrolled(target: Element, root: HTMLElement) {
  for (let node: Element | null = target; node; node = node.parentElement) {
    if (node.scrollTop > 1) return true;
    if (node === root) break;
  }
  return false;
}

/** Follow a downward touch from the top of a list, including a touch on a row. */
export function useDrawerPullDismiss<T extends HTMLElement>(onClose: (() => void) | null, surface: 'drawer' | 'comments' = 'drawer') {
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  const enabled = !!onClose;
  const detach = useRef<(() => void) | null>(null);

  return useCallback((root: T | null) => {
    detach.current?.();
    detach.current = null;
    if (!root || !enabled) return;
    // Split comments animate transform through Framer Motion, so compose
    // their finger offset with that motion using the individual translate.
    const comments = surface === 'comments';
    const sheet = comments ? root : root.closest<HTMLElement>('[data-vaul-drawer]');
    const property = comments ? 'translate' : 'transform';
    const position = (y: number) => comments ? `0 ${y}px` : `translate3d(0, ${y}px, 0)`;
    if (!sheet) return;
    let start: { x: number; y: number; origin: Element } | null = null;
    let dragging = false;
    let lastY = 0;
    let lastTime = 0;
    let speed = 0;
    let restoreTimer = 0;
    let clickTimer = 0;
    let transition = '';
    let transform = '';
    let recovering = false;
    let requestedClose = false;

    const restore = () => {
      window.clearTimeout(restoreTimer);
      if (!recovering) return;
      recovering = false;
      sheet.style.transition = transition;
      sheet.style[property] = transform;
    };
    const settle = () => {
      recovering = true;
      sheet.style.transition = `${property} 220ms cubic-bezier(0.2, 0.8, 0.2, 1)`;
      sheet.style[property] = transform || (comments ? '0 0px' : 'translate3d(0, 0, 0)');
      restoreTimer = window.setTimeout(restore, 240);
    };
    const cancel = () => {
      if (dragging) settle();
      dragging = false;
      start = null;
    };
    const swallow = (event: Event) => {
      event.preventDefault();
      event.stopPropagation();
    };
    const allowClick = () => {
      window.clearTimeout(clickTimer);
      root.removeEventListener('click', swallow, true);
    };

    const onStart = (event: TouchEvent) => {
      cancel();
      allowClick();
      if (requestedClose) {
        requestedClose = false;
        window.clearTimeout(restoreTimer);
        settle();
      }
      const target = event.target;
      if (event.touches.length !== 1 || !(target instanceof Element) ||
          (!comments && target.closest('[data-vaul-drawer]') !== sheet) || onControl(target) ||
          (comments && target.closest('button, a'))) return;
      const reserved = target.closest('[data-vaul-no-drag]');
      if (reserved && root.contains(reserved) && reserved !== root && !reserved.hasAttribute('data-drawer-pull')) return;
      if (scrolled(target, root)) return;
      const touch = event.touches[0];
      start = { x: touch.clientX, y: touch.clientY, origin: target };
      lastY = touch.clientY;
      lastTime = event.timeStamp;
      speed = 0;
    };

    const onMove = (event: TouchEvent) => {
      if (!start) return;
      if (event.touches.length !== 1) return cancel();
      const touch = event.touches[0];
      const dx = touch.clientX - start.x;
      const dy = touch.clientY - start.y;
      if (!dragging) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) < SLIP) return;
        // On iOS, vaul's document-level capture listener cancels every
        // touchmove that would pull a list past its top, so it always arrives
        // here prevented. Only the comments surface can honour that signal.
        if (dy <= Math.abs(dx) || (comments && event.defaultPrevented) || !event.cancelable ||
            onControl(start.origin) || scrolled(start.origin, root)) return cancel();
        if (recovering) {
          // Take over an interrupted return at its current visual position.
          const current = getComputedStyle(sheet)[property];
          if (comments) {
            start.y -= parseFloat(current.split(' ')[1]) || 0;
          } else if (current && current !== 'none' && typeof DOMMatrixReadOnly !== 'undefined') {
            start.y -= Math.max(0, new DOMMatrixReadOnly(current).m42);
          }
          restore();
        }
        transition = sheet.style.transition;
        transform = sheet.style[property];
        sheet.style.transition = 'none';
        dragging = true;
      }
      if (event.cancelable) event.preventDefault();
      const dt = event.timeStamp - lastTime;
      if (dt > 0) {
        const instant = (touch.clientY - lastY) / dt;
        speed = dt > 60 || !speed ? instant : speed * 0.35 + instant * 0.65;
      }
      lastTime = event.timeStamp;
      lastY = touch.clientY;
      sheet.style[property] = position(Math.max(0, lastY - start.y));
    };

    const onEnd = (event: TouchEvent) => {
      if (!start) return;
      if (!dragging) {
        const end = event.changedTouches?.[0];
        if (comments && end && end.clientY - start.y > Math.max(60, Math.abs(end.clientX - start.x) * 1.5)) {
          closeRef.current?.();
        }
        return cancel();
      }
      const distance = lastY - start.y;
      const velocity = event.timeStamp - lastTime > 65 ? 0 : speed;
      dragging = false;
      start = null;
      // Suppress the synthesized click, but allow a new tap immediately.
      root.addEventListener('click', swallow, { capture: true, once: true });
      clickTimer = window.setTimeout(allowClick, 350);
      if (velocity > -0.5 && (distance >= (comments ? 60 : 76) || (distance >= 24 && velocity >= 0.55))) {
        if (comments) {
          closeRef.current?.();
          return;
        }
        requestedClose = true;
        closeRef.current?.();
        // A controlled owner may ask for confirmation and keep the sheet up.
        restoreTimer = window.setTimeout(() => {
          requestedClose = false;
          if (sheet.isConnected && sheet.dataset.state !== 'closed') settle();
        }, 48);
      } else {
        settle();
      }
    };

    root.addEventListener('touchstart', onStart, { passive: true });
    root.addEventListener('touchmove', onMove, { passive: false });
    root.addEventListener('touchend', onEnd);
    root.addEventListener('touchcancel', cancel);
    detach.current = () => {
      root.removeEventListener('touchstart', onStart);
      root.removeEventListener('touchmove', onMove);
      root.removeEventListener('touchend', onEnd);
      root.removeEventListener('touchcancel', cancel);
      allowClick();
      if (dragging || requestedClose) recovering = true;
      restore();
    };
  }, [enabled, surface]);
}
