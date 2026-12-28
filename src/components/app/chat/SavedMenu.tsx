import type { ReactNode } from 'react';
import { ContextMenu, ContextMenuContent, ContextMenuItem, ContextMenuTrigger } from '@/components/ui/context-menu';
import { DropdownMenuItem } from '@/components/ui/dropdown-menu';

/** One row of a Saved messages menu, shown the same in the ⋯ menu and the right-click menu. */
export interface SavedMenuAction {
  key: string;
  icon: ReactNode;
  label: string;
  onSelect: () => void;
  danger?: boolean;
  disabled?: boolean;
}

/** The rows for the ⋯ (dropdown) menu. */
export function savedDropdownItems(actions: SavedMenuAction[]) {
  return actions.map(a => (
    <DropdownMenuItem key={a.key} disabled={a.disabled} className={a.danger ? 'text-red-400' : undefined} onSelect={a.onSelect}>
      {a.icon}{a.label}
    </DropdownMenuItem>
  ));
}

/**
 * Right-click opens the same menu at the pointer. When some text is selected
 * the browser's own menu shows instead, so Copy works as people expect.
 */
export function SavedContextMenu({ actions, children }: { actions: SavedMenuAction[]; children: ReactNode }) {
  return (
    <div onContextMenuCapture={(e) => { if (window.getSelection()?.toString().trim()) e.stopPropagation(); }}>
      <ContextMenu modal={false}>
        <ContextMenuTrigger asChild>{children}</ContextMenuTrigger>
        <ContextMenuContent data-glass-menu>
          {actions.map(a => (
            <ContextMenuItem key={a.key} disabled={a.disabled} className={a.danger ? 'text-red-400' : undefined} onSelect={a.onSelect}>
              {a.icon}{a.label}
            </ContextMenuItem>
          ))}
        </ContextMenuContent>
      </ContextMenu>
    </div>
  );
}
