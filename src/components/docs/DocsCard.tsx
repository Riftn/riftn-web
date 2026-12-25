import * as React from 'react';
import { cn } from '@/lib/utils';

/**
 * One part of a docs page: a heading and its words, straight on the page.
 *
 * Same parts as `ui/card` so a page reads the same in code, but with no box: a
 * docs page is one sheet, and a border around every heading made each page a
 * stack of tiles.
 */
type DivProps = React.HTMLAttributes<HTMLDivElement>;

const Card = ({ className, ...props }: DivProps) => (
  <div className={cn('min-w-0 text-foreground', className)} {...props} />
);

const CardHeader = ({ className, ...props }: DivProps) => (
  <div className={cn('flex flex-col gap-1 pb-3', className)} {...props} />
);

const CardTitle = ({ className, ...props }: React.HTMLAttributes<HTMLHeadingElement>) => (
  <h3 className={cn('text-xl font-semibold leading-snug tracking-tight', className)} {...props} />
);

const CardDescription = ({ className, ...props }: React.HTMLAttributes<HTMLParagraphElement>) => (
  <p className={cn('text-sm text-muted-foreground', className)} {...props} />
);

const CardContent = ({ className, ...props }: DivProps) => (
  <div className={cn('min-w-0', className)} {...props} />
);

export { Card, CardHeader, CardTitle, CardDescription, CardContent };
