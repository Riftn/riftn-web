import type { ComponentProps } from 'react';
import { Checkbox } from '@/components/ui/checkbox';
import { cn } from '@/lib/utils';

/** The tick in front of anything that can't be undone: its empty box is easy to see on every theme. */
export function DeleteTick({ className, ...props }: ComponentProps<typeof Checkbox>) {
  return (
    <Checkbox
      className={cn('border-foreground/60 data-[state=checked]:border-foreground data-[state=checked]:bg-foreground data-[state=checked]:text-background', className)}
      {...props}
    />
  );
}
