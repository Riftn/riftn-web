import * as React from "react";
import { overlayRoot } from "@/lib/overlay-root";
import * as PopoverPrimitive from "@radix-ui/react-popover";

import { cn } from "@/lib/utils";
import { OverlayContentPresent, useOverlayLifetime } from "@/hooks/use-overlay-lifetime";
import { OverlayExit, useOverlayExitRef } from '@/components/ui/overlay-exit';

const Popover = ({ onOpenChange, ...props }: React.ComponentProps<typeof PopoverPrimitive.Root>) => {
  const lifetime = useOverlayLifetime(props.open, props.defaultOpen, onOpenChange);
  return <OverlayContentPresent.Provider value={lifetime.present}><OverlayExit present={lifetime.present}>
    <PopoverPrimitive.Root {...props} open={lifetime.open} onOpenChange={lifetime.onChange} />
  </OverlayExit></OverlayContentPresent.Provider>;
};

const PopoverTrigger = PopoverPrimitive.Trigger;

/** What the popover sits beside, for one opened by hover or its own state. */
const PopoverAnchor = PopoverPrimitive.Anchor;

const PopoverContent = React.forwardRef<
  React.ElementRef<typeof PopoverPrimitive.Content>,
  React.ComponentPropsWithoutRef<typeof PopoverPrimitive.Content>
>(({ className, align = "center", sideOffset = 4, ...props }, ref) => {
  const present = React.useContext(OverlayContentPresent);
  const surfaceRef = useOverlayExitRef(ref);
  if (!present) return null;
  return (
  <PopoverPrimitive.Portal container={overlayRoot()}>
    <PopoverPrimitive.Content
      ref={surfaceRef}
      align={align}
      sideOffset={sideOffset}
      className={cn(
        "z-[150] w-72 rounded-2xl p-4 text-white shadow-2xl outline-none data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0 data-[state=closed]:zoom-out-95 data-[state=open]:zoom-in-95 data-[side=bottom]:slide-in-from-top-2 data-[side=left]:slide-in-from-right-2 data-[side=right]:slide-in-from-left-2 data-[side=top]:slide-in-from-bottom-2",
        "bg-zinc-900/70 backdrop-blur-xl border-0",
        className,
      )}
      {...props}
    />
  </PopoverPrimitive.Portal>
  );
});
PopoverContent.displayName = PopoverPrimitive.Content.displayName;

export { Popover, PopoverAnchor, PopoverTrigger, PopoverContent };
