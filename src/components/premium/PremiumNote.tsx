import type { MouseEvent, RefObject } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { Popover, PopoverAnchor, PopoverContent } from '@/components/ui/popover';
import { PremiumTick } from './PremiumMark';

/** What the blue tick means, beside the tick that was tapped. */
export default function PremiumNote({ open, onOpenChange, onMore, anchor }: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Show the plans right here. A new-tab press still follows the link. */
  onMore: () => void;
  anchor: RefObject<HTMLSpanElement>;
}) {
  const { t } = useTranslation();
  const more = (event: MouseEvent) => {
    onOpenChange(false);
    if (event.metaKey || event.ctrlKey || event.shiftKey) return;
    event.preventDefault();
    onMore();
  };
  return (
    <Popover open={open} onOpenChange={onOpenChange}>
      <PopoverAnchor virtualRef={anchor} />
      <PopoverContent
        data-premium-note
        side="top"
        sideOffset={8}
        collisionPadding={12}
        className="w-60 p-3 text-left"
        // A press on the tick itself is the tick's own toggle.
        onInteractOutside={(event) => { if (anchor.current?.contains(event.target as Node)) event.preventDefault(); }}
        // The note is drawn inside the row it explains, so its presses stop here.
        onClick={(event) => event.stopPropagation()}
        onDoubleClick={(event) => event.stopPropagation()}
        onContextMenu={(event) => event.stopPropagation()}
      >
        <p className="flex items-center gap-1.5 text-sm font-semibold">
          <PremiumTick className="h-4 w-4 shrink-0" />
          {t('premiumPlan.member', 'Premium member')}
        </p>
        <p className="mt-1 text-[13px] leading-[18px]">{t('premiumPlan.tickAbout', 'The blue tick comes with Riftn Premium.')}</p>
        <Link to="/premium" onClick={more} className="mt-2 inline-flex min-h-8 items-center text-[13px] font-semibold underline underline-offset-4">
          {t('premiumPlan.tickMore', 'See what Premium includes')}
        </Link>
      </PopoverContent>
    </Popover>
  );
}
