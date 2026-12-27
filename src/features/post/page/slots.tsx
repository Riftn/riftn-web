/**
 * The create post page lays the composer's own parts out in new places.
 *
 * Every part (the editor, the tools, the settings) keeps rendering from the
 * component that owns it; on the page it portals into a named slot, and the
 * layout decides where that slot sits for each post type. A slot is one DOM
 * node for the life of the page, so moving the editor from the work area to
 * the side never remounts it and never loses a word.
 */
import { createContext, useContext, useLayoutEffect, useMemo, useRef, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import type { CreateType } from './types';

export type SlotName =
  | 'article' | 'articleSide' | 'end' | 'links' | 'media' | 'notes' | 'options' | 'plan' | 'progress'
  | 'quoted' | 'sound' | 'studio' | 'tiles' | 'timing' | 'title' | 'tools' | 'words';

export interface ComposerPage {
  type: CreateType;
  quoting: boolean;
  node: (name: SlotName) => HTMLDivElement;
}

const ComposerPageContext = createContext<ComposerPage | null>(null);

/** The page the composer is laid out on, or null in the drawer. */
export const useComposerPage = () => useContext(ComposerPageContext);

export function ComposerPageProvider({ type, quoting, children }: { type: CreateType; quoting: boolean; children: ReactNode }) {
  const nodes = useRef(new Map<SlotName, HTMLDivElement>());
  const page = useMemo<ComposerPage>(() => ({
    type,
    quoting,
    node: (name) => {
      let el = nodes.current.get(name);
      if (!el) {
        el = document.createElement('div');
        el.dataset.cpSlot = name;
        nodes.current.set(name, el);
      }
      return el;
    },
  }), [type, quoting]);
  return <ComposerPageContext.Provider value={page}>{children}</ComposerPageContext.Provider>;
}

/** Draws `children` wherever the layout put this slot. */
export function PageSlot({ name, children }: { name: SlotName; children: ReactNode }) {
  const page = useComposerPage();
  return page ? createPortal(children, page.node(name)) : null;
}

/** The place in the layout where a slot shows. */
export function SlotHost({ name, className }: { name: SlotName; className?: string }) {
  const page = useComposerPage();
  const host = useRef<HTMLDivElement>(null);
  const node = page?.node(name);
  useLayoutEffect(() => {
    const el = host.current;
    if (!el || !node) return;
    const focused = node.contains(document.activeElement) ? document.activeElement as HTMLElement : null;
    el.appendChild(node);
    focused?.focus({ preventScroll: true });
    return () => { if (node.parentNode === el) el.removeChild(node); };
  }, [node]);
  return <div ref={host} data-cp-host={name} className={className} />;
}
