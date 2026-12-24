/**
 * Right-click menu for everything that is not a post or a message
 * ================================================================
 * People, communities, events, stages, books, stores, plain links to our own
 * pages, and the assistant's answers. Posts (lib/post-menu), comments and chat
 * lines keep their own richer menus: this one only sees a right-click that
 * nothing nearer has answered.
 *
 * A row opts in with one attribute:
 *   data-item-menu="/alice"            a page of ours (person, event, book…)
 *   data-item-hold="off"               computers only, the row has its own hold
 *   data-text-menu                     words to copy (an assistant answer)
 *   data-text-menu="row"               the chat row around them
 * Links (`<a href>`) to our own pages need nothing.
 *
 * On a touch screen the same rows open the menu on a hold. This file is the
 * small part that ships with the app; the menu itself (ItemMenuHost) loads the
 * first time it is needed.
 */

import { useSyncExternalStore } from 'react';
import { profilePath } from '@/lib/profile-path';
import { tapVibrate } from '@/lib/tap-vibration';

export interface ItemMenuOpen {
  point: { x: number; y: number };
  /** The page the row leads to; null for words. */
  path: string | null;
  /** The words under the pointer, for Copy text. */
  text: string | null;
  /** The row itself: Open does exactly what a click on it does. */
  el: HTMLElement;
  seq: number;
}

let current: ItemMenuOpen | null = null;
let seq = 0;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

export function closeItemMenu() {
  if (!current) return;
  current = null;
  emit();
}

export function useItemMenuState(): ItemMenuOpen | null {
  return useSyncExternalStore((l) => { listeners.add(l); return () => { listeners.delete(l); }; }, () => current, () => null);
}

const OWN_HOSTS = /^(?:www\.)?(?:riftn\.com|dehub\.io)$/i;

/** The in-app path of a link to our own site; null for every other link. */
export function ownLinkPath(link: HTMLAnchorElement): string | null {
  if (link.hasAttribute('download') || !/^https?:$/.test(link.protocol)) return null;
  if (link.host !== window.location.host && !OWN_HOSTS.test(link.hostname)) return null;
  // "#top" and empty links go nowhere worth copying.
  if ((link.getAttribute('href') ?? '').startsWith('#')) return null;
  return `${link.pathname}${link.search}${link.hash}`;
}

type Hit = Omit<ItemMenuOpen, 'point' | 'seq'>;

/** What a right-click (or a hold) on `target` should open, or null to leave it to the browser. */
export function itemAt(target: Element | null, touch: boolean): Hit | null {
  if (!target?.closest) return null;
  if (target.closest('input, textarea, select, [contenteditable="true"], [data-msg-menu]')) return null;
  const selection = window.getSelection();
  if (selection && !selection.isCollapsed && selection.toString().trim() && selection.containsNode(target, true)) return null;

  const el = target.closest<HTMLElement>('[data-item-menu], [data-text-menu], a[href]');
  if (!el) return null;
  const marked = el.dataset.itemMenu;
  if (marked) return touch && el.dataset.itemHold === 'off' ? null : { path: marked, text: null, el };
  if (el instanceof HTMLAnchorElement) {
    // A phone's own hold on a link is left alone unless the row is marked.
    const path = touch ? null : ownLinkPath(el);
    return path ? { path, text: null, el } : null;
  }
  // A whole chat row stands for the words in it, not its buttons and pictures.
  if (target.closest('img, video, button')) return null;
  const words = el.dataset.textMenu === 'row' ? el.querySelector<HTMLElement>('[data-text-menu]') : el;
  const text = (words?.innerText ?? words?.textContent ?? '').trim();
  return words && text ? { path: null, text, el: words } : null;
}

function open(point: { x: number; y: number }, hit: Hit) {
  seq += 1;
  current = { ...hit, point, seq };
  emit();
}

const HOLD_MS = 450;
const SLOP_PX = 10;

/** One set of listeners for the whole app. Returns the clean-up. */
export function watchItemMenus(): () => void {
  let timer: ReturnType<typeof setTimeout> | undefined;
  let start = { x: 0, y: 0, id: -1 };
  let firedAt = 0;
  const cancel = () => { clearTimeout(timer); timer = undefined; start.id = -1; };

  const onContextMenu = (event: MouseEvent) => {
    // Android sends its own right-click a moment after our hold.
    if (Date.now() - firedAt < 1500) { event.preventDefault(); return; }
    if (event.defaultPrevented || event.shiftKey) return;
    const hit = itemAt(event.target as Element | null, (event as PointerEvent).pointerType === 'touch');
    if (!hit) return;
    event.preventDefault();
    cancel();
    open({ x: event.clientX, y: event.clientY }, hit);
  };
  const onDown = (event: PointerEvent) => {
    cancel();
    if (event.pointerType !== 'touch' || !event.isPrimary) return;
    const target = event.target as Element | null;
    if (!target?.closest?.('[data-item-menu], [data-text-menu]')) return;
    const point = { x: event.clientX, y: event.clientY };
    start = { ...point, id: event.pointerId };
    timer = setTimeout(() => {
      timer = undefined;
      const hit = itemAt(target, true);
      if (!hit || !hit.el.isConnected) return;
      firedAt = Date.now();
      open(point, hit);
      try { tapVibrate(8); } catch { /* not on iOS */ }
    }, HOLD_MS);
  };
  const onMove = (event: PointerEvent) => {
    if (start.id === event.pointerId && Math.hypot(event.clientX - start.x, event.clientY - start.y) > SLOP_PX) cancel();
  };
  // The tap that ends the hold must not also open the row.
  const onClick = (event: MouseEvent) => {
    if (!event.isTrusted || Date.now() - firedAt > 800) return;
    if ((event.target as Element | null)?.closest?.('[data-msg-menu]')) return;
    event.preventDefault();
    event.stopPropagation();
  };

  document.addEventListener('contextmenu', onContextMenu);
  document.addEventListener('pointerdown', onDown, true);
  document.addEventListener('pointermove', onMove, { capture: true, passive: true });
  document.addEventListener('pointerup', cancel, true);
  document.addEventListener('pointercancel', cancel, true);
  document.addEventListener('click', onClick, true);
  return () => {
    cancel();
    document.removeEventListener('contextmenu', onContextMenu);
    document.removeEventListener('pointerdown', onDown, true);
    document.removeEventListener('pointermove', onMove, true);
    document.removeEventListener('pointerup', cancel, true);
    document.removeEventListener('pointercancel', cancel, true);
    document.removeEventListener('click', onClick, true);
  };
}

/** Marks a row that leads to somebody's profile. Nothing to lead to, no mark. */
export function personMenu(handle?: string | null, address?: string | null): { 'data-item-menu'?: string } {
  const who = handle?.replace(/^@+/, '') || address;
  return who ? { 'data-item-menu': profilePath(who) } : {};
}
