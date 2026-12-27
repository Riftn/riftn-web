/** One setting on the create post page: what it is, what it is set to, one tap to change it. */
import type { MouseEventHandler, ReactNode } from 'react';
import Check from '@/components/ui/cut-icons/check';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { cn } from '@/lib/utils';

interface TileProps {
  icon: ReactNode;
  label: string;
  value: ReactNode;
  /** Lit when the setting is on; a setting left alone stays quiet. */
  on?: boolean;
  onMouseDown?: MouseEventHandler<HTMLButtonElement>;
  onClick?: () => void;
  disabled?: boolean;
  /** Announced as a switch when the tap turns it on or off. */
  toggles?: boolean;
  title?: string;
  /** A small button of its own at the end of the tile. */
  extra?: ReactNode;
}

export function Tile({ icon, label, value, on = false, onMouseDown, onClick, disabled, toggles, title, extra }: TileProps) {
  return (
    <div className="cp-tile" data-on={on || undefined} data-has-extra={extra ? '' : undefined}>
      <button
        type="button"
        role={toggles ? 'switch' : undefined}
        aria-checked={toggles ? on : undefined}
        aria-haspopup={toggles ? undefined : 'dialog'}
        disabled={disabled}
        onMouseDown={onMouseDown}
        onClick={onClick}
        title={title}
      >
        {icon}
        <span><i>{label}</i><b>{value}</b></span>
      </button>
      {extra}
    </div>
  );
}

interface ChoiceTileProps {
  icon: ReactNode;
  label: string;
  value: string;
  /** The open default: picked, the tile stays quiet. */
  offValue: string;
  options: { value: string; label: string }[];
  onChange: (value: string) => void;
  title?: string;
  /** What the tile reads when the option's own label says more than fits. */
  shown?: string;
}

export function ChoiceTile({ icon, label, value, offValue, options, onChange, title, shown }: ChoiceTileProps) {
  const current = options.find((o) => o.value === value) ?? options[0];
  return (
    <DropdownMenu>
      <div className="cp-tile" data-on={value !== offValue || undefined}>
        <DropdownMenuTrigger asChild>
          <button type="button" title={title}>
            {icon}
            <span><i>{label}</i><b>{shown ?? current.label}</b></span>
          </button>
        </DropdownMenuTrigger>
      </div>
      <DropdownMenuContent align="start" className="cp-menu" data-glass-menu>
        {options.map((o) => (
          <DropdownMenuItem key={o.value} onSelect={() => onChange(o.value)} className={cn('min-h-10 gap-3 rounded-[10px] px-3 text-sm', o.value === value && 'font-semibold')}>
            <span className="min-w-0 flex-1">{o.label}</span>
            {o.value === value && <Check className="h-4 w-4" />}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
