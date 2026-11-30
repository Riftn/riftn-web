import { clsx, type ClassValue } from "clsx";
import { extendTailwindMerge } from "tailwind-merge";

/* `rounded-avatar` (tailwind.config.ts) is a corner like `rounded-md`, so a
   passed `rounded-avatar` replaces a component's default corner instead of
   both landing and the stylesheet order picking one. */
const twMerge = extendTailwindMerge({ extend: { classGroups: { rounded: [{ rounded: ["avatar"] }] } } });

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}
