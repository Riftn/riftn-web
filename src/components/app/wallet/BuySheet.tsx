import type { ReactNode } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Drawer, DrawerContent, DrawerHeader, DrawerTitle } from '@/components/ui/drawer';
import { createViewportQuery } from '@/hooks/use-viewport-query';
import { cn } from '@/lib/utils';

/** Where a dialog turns into a sheet on the bottom edge. */
const useIsSheet = createViewportQuery('(max-width: 639px)');

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  /** Classes for the centred card on wider screens. */
  className?: string;
  children: ReactNode;
};

/**
 * Buying tokens over the wallet. On a phone it is a real drawer, so a pull down
 * anywhere on it closes it. A dialog only looked like one and ignored the pull.
 */
export function BuySheet({ open, onOpenChange, title, className, children }: Props) {
  const sheet = useIsSheet();
  if (sheet) {
    return (
      <Drawer open={open} onOpenChange={onOpenChange}>
        <DrawerContent scrollable glass data-wallet-page className="px-4 pb-6">
          <DrawerHeader className="pl-0 pb-1">
            <DrawerTitle className="text-white">{title}</DrawerTitle>
          </DrawerHeader>
          <div className="grid gap-4">{children}</div>
        </DrawerContent>
      </Drawer>
    );
  }
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent data-wallet-page className={cn('bg-zinc-950 border-zinc-800 max-w-md', className)}>
        <DialogHeader className="text-start">
          <DialogTitle className="text-white">{title}</DialogTitle>
        </DialogHeader>
        {children}
      </DialogContent>
    </Dialog>
  );
}
