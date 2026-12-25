/**
 * DESIGN SYSTEM RULE: Always use this Tooltip component instead of the native
 * HTML `title` attribute. The `title` attribute creates ugly black browser tooltips.
 * This component provides our liquid glass styled tooltips.
 * 
 * Usage:
 * <Tooltip>
 *   <TooltipTrigger asChild><button>Hover me</button></TooltipTrigger>
 *   <TooltipContent>Tooltip text</TooltipContent>
 * </Tooltip>
 * 
 * NEVER use: title="Some tooltip" on elements
 */
import * as React from "react";
import { overlayRoot } from "@/lib/overlay-root";
import { Slot } from "@radix-ui/react-slot";
import * as TooltipPrimitive from "@radix-ui/react-tooltip";

import { nothingHovers } from "@/lib/nothing-hovers";
import { cn } from "@/lib/utils";

const TooltipProvider = TooltipPrimitive.Provider;

/** On a phone no pointer can bring the label up, so only what it labels is drawn. */
const LabelledOnly = React.createContext(false);

const Tooltip = (props: React.ComponentPropsWithoutRef<typeof TooltipPrimitive.Root>) => {
  const [phone] = React.useState(nothingHovers);
  // One the page opens by itself shows everywhere.
  const labelledOnly = phone && props.open === undefined && !props.defaultOpen;
  return (
    <LabelledOnly.Provider value={labelledOnly}>
      {labelledOnly ? props.children : <TooltipPrimitive.Root {...props} />}
    </LabelledOnly.Provider>
  );
};

const TooltipTrigger = React.forwardRef<
  React.ElementRef<typeof TooltipPrimitive.Trigger>,
  React.ComponentPropsWithoutRef<typeof TooltipPrimitive.Trigger>
>((props, ref) => {
  if (!React.useContext(LabelledOnly)) return <TooltipPrimitive.Trigger ref={ref} {...props} />;
  const { asChild, ...rest } = props;
  const Labelled = asChild ? Slot : "button";
  return <Labelled data-state="closed" {...rest} ref={ref} />;
});
TooltipTrigger.displayName = TooltipPrimitive.Trigger.displayName;

const TooltipContent = React.forwardRef<
  React.ElementRef<typeof TooltipPrimitive.Content>,
  React.ComponentPropsWithoutRef<typeof TooltipPrimitive.Content>
>(({ className, sideOffset = 4, ...props }, ref) => React.useContext(LabelledOnly) ? null : (
  <TooltipPrimitive.Portal container={overlayRoot()}>
    <TooltipPrimitive.Content
      ref={ref}
      sideOffset={sideOffset}
      // Liquid glass frost, tint and ink come from styles/glass-surfaces.css.
      data-glass-tooltip=""
      className={cn(
        "z-50 overflow-hidden rounded-md px-2 py-1 text-[11px] font-medium leading-tight animate-in fade-in-0 zoom-in-95 data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=closed]:zoom-out-95 data-[side=bottom]:slide-in-from-top-2 data-[side=left]:slide-in-from-right-2 data-[side=right]:slide-in-from-left-2 data-[side=top]:slide-in-from-bottom-2",
        className,
      )}
      {...props}
    />
  </TooltipPrimitive.Portal>
));
TooltipContent.displayName = TooltipPrimitive.Content.displayName;

export { Tooltip, TooltipTrigger, TooltipContent, TooltipProvider };
