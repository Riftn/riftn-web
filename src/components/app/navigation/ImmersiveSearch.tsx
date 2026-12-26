import { useAppTheme } from '@/contexts/ThemeContext';
import { createContext, useContext, useMemo, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';

const Slot = createContext<{
  path: string;
  node: HTMLDivElement | null;
  mount: (node: HTMLDivElement | null) => void;
} | null>(null);

export function ImmersiveSearchProvider({ path, children }: { path?: string; children: ReactNode }) {
  const [node, mount] = useState<HTMLDivElement | null>(null);
  const value = useMemo(() => path ? { path, node, mount } : null, [path, node]);
  return <Slot.Provider value={value}>{children}</Slot.Provider>;
}

export function useImmersivePage() {
  return useAppTheme().theme === 'immersive';
}

export function SearchHost() {
  const slot = useContext(Slot);
  return slot ? <div data-im-search ref={slot.mount} /> : null;
}

// A cached page retains its old router context. Only the current URL owns
// the toolbar, even while the outgoing page is finishing a transition.
export function PageSearch({ path, children }: { path: string; children: ReactNode }) {
  const slot = useContext(Slot);
  if (!slot) return <>{children}</>;
  return slot.path === path && slot.node ? createPortal(children, slot.node) : null;
}
