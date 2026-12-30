import { ChevronDown } from 'lucide-react';
import { cn } from '@/lib/utils';

/** The thin line between two parts of the rail: the page's own ink, so it holds on every theme. */
export function RailDivider() {
  return <div aria-hidden data-rail-divider className="!my-2 mx-2.5 h-px flex-none bg-foreground opacity-[0.14]" />;
}

/** A group's name. A click folds the group; the arrow only shows under the pointer. */
export function RailGroupHeader({ name, folded, active, disabled, light, onToggle }: {
  name: string;
  folded: boolean;
  /** The open page is in this group while it is folded. */
  active: boolean;
  disabled: boolean;
  light: boolean;
  onToggle: () => void;
}) {
  return (
    <button
      type="button"
      data-rail-group-name
      aria-expanded={!folded}
      disabled={disabled}
      onClick={onToggle}
      className={cn(
        'group/name flex h-9 w-full flex-none items-center justify-between px-2.5 text-left text-[13px] font-semibold transition-colors',
        light
          ? cn(active ? 'text-black' : 'text-[rgba(11,11,13,0.76)]', 'hover:text-black')
          : cn(active ? 'text-white' : 'text-zinc-400', 'hover:text-white'),
      )}
    >
      <span className="truncate">{name}</span>
      <ChevronDown
        aria-hidden
        className={cn(
          'h-4 w-4 flex-none opacity-0 transition-[opacity,rotate] duration-200 ease-out motion-reduce:transition-none',
          !disabled && 'group-hover/name:opacity-100 group-focus-visible/name:opacity-100 [@media(hover:none)]:opacity-100',
          folded && '-rotate-90 rtl:rotate-90',
        )}
      />
    </button>
  );
}
