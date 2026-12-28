/**
 * The options drawer a hold on a live picture opens on phones. Its rows take
 * the same props as the three-dot menu's items, so both draw one list.
 */
import { createContext, useContext, type ButtonHTMLAttributes, type ReactNode } from 'react';
import { Drawer, DrawerContent, DrawerHeader, DrawerTitle } from '@/components/ui/drawer';
import { cn } from '@/lib/utils';

const CloseContext = createContext<() => void>(() => {});

interface RowProps extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'onSelect'> {
  /** Call preventDefault on the event to keep the drawer open. */
  onSelect?: (event: Event) => void;
}

export function LiveHoldRow({ onSelect, onClick, className, children, ...props }: RowProps) {
  const close = useContext(CloseContext);
  return (
    <button
      type="button"
      {...props}
      onClick={(e) => {
        const event = new Event('select', { cancelable: true });
        onClick?.(e);
        onSelect?.(event);
        if (!event.defaultPrevented) close();
      }}
      className={cn(
        className,
        'flex min-h-11 w-full items-center gap-3 rounded-xl px-4 py-3 text-left text-[15px] transition-colors hover:bg-transparent active:bg-white/10 disabled:opacity-50 [&>svg]:h-5 [&>svg]:w-5 [&>svg]:shrink-0',
      )}
    >
      {children}
    </button>
  );
}

export function LiveHoldDrawer({ open, onOpenChange, title, children }: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  children: ReactNode;
}) {
  return (
    <Drawer open={open} onOpenChange={onOpenChange}>
      {/* The title sits above the list, not in it, so it pulls the drawer down
          wherever the list is scrolled to. */}
      <DrawerContent data-hold-glass column glass hideHandle={false} className="px-4 pb-6">
        <DrawerHeader className="pl-0 shrink-0 pb-2 pt-2 text-left">
          <DrawerTitle className="text-white text-lg">{title}</DrawerTitle>
        </DrawerHeader>
        <CloseContext.Provider value={() => onOpenChange(false)}>
          <div data-drawer-scroll className="min-h-0 flex-auto overflow-y-auto [touch-action:pan-y]">
            <div data-live-hold-drawer className="flex flex-col gap-1">{children}</div>
          </div>
        </CloseContext.Provider>
      </DrawerContent>
    </Drawer>
  );
}
