import { createContext, forwardRef, useContext, useId, useState, type ButtonHTMLAttributes, type MouseEvent, type ReactNode } from 'react';
import { ChevronDown } from 'lucide-react';

import { cn } from '@/lib/utils';
import { SettingInfo } from './SettingInfo';

/** The whole row fades once; its switch does not fade a second time inside it. */
const FADED = 'opacity-60 [&_[role=switch]]:!opacity-100';

/**
 * One material for every inline control on the settings page — select
 * triggers, small action buttons, the follow-requests button. `bg-zinc-800` is
 * the hook the glass themes frost inside a bento and the light theme
 * hairlines, so this is the themed control surface, not just the dark one.
 */
export const SETTINGS_CONTROL_CLASS =
  'h-9 rounded-xl border border-zinc-700 bg-zinc-800 px-3 text-sm font-medium text-white shadow-none backdrop-blur-none transition-colors hover:bg-zinc-700 disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:bg-zinc-800';

/** Full-width form fields (profile, social links). Same material, one size. */
export const SETTINGS_FIELD_CLASS =
  'h-10 rounded-xl border-white/10 bg-white/5 text-white placeholder:text-zinc-500';

/**
 * Action button that sits beside an input inside a settings form row. Same
 * material as SETTINGS_CONTROL_CLASS, sized to SETTINGS_FIELD_CLASS: a
 * `size="sm"` button is 36px and reads a notch short next to a 40px field.
 */
export const SETTINGS_INLINE_ACTION_CLASS =
  'h-10 shrink-0 rounded-xl border border-zinc-700 bg-zinc-800 px-3 text-sm font-medium text-white shadow-none backdrop-blur-none transition-colors hover:bg-zinc-700 disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:bg-zinc-800';

/** Form field label: one weight, one colour, one gap to its field. */
export const SETTINGS_LABEL_CLASS = 'mb-1.5 block text-sm font-medium text-white';

/** Section heading above a group of rows. */
export const SETTINGS_HEADING_CLASS = 'mb-4 flex items-center gap-2 text-sm font-medium text-zinc-400';

/**
 * A row's small action (Add, Remove, Connect): the house quiet button at row
 * size. Passes its ref on, so a menu opened from it knows where to appear.
 */
export const SettingsButton = forwardRef<HTMLButtonElement, ButtonHTMLAttributes<HTMLButtonElement> & {
  /** Beside an input: as tall as the field. */
  field?: boolean;
}>(function SettingsButton({ className, style, field = false, ...props }, ref) {
  return (
    <button
      ref={ref}
      type="button"
      data-kit-button="quiet"
      data-settings-button=""
      {...props}
      className={cn('relative shrink-0 text-white after:absolute after:-inset-y-1 after:inset-x-0', className)}
      style={{ height: field ? 40 : 36, paddingInline: 12, ...style }}
    />
  );
});

const InGroup = createContext(false);

/** One block of settings: a small heading, then its rows on a single rhythm. */
export function SettingsGroup({ title, anchor, children }: {
  title: string;
  anchor?: string;
  children: ReactNode;
}) {
  return (
    <section data-setting-anchor={anchor} data-settings-group="" className="border-t border-zinc-800 pt-5">
      <h3 className={SETTINGS_HEADING_CLASS}>{title}</h3>
      <InGroup.Provider value><div className="space-y-2">{children}</div></InGroup.Provider>
    </section>
  );
}

/** A form field's name, with room at the end for a live status. */
export function SettingsFieldLabel({ htmlFor, info, status, children }: {
  htmlFor?: string;
  info?: ReactNode;
  status?: ReactNode;
  children: string;
}) {
  return (
    <div className="mb-1.5 flex min-h-5 items-center gap-1.5">
      <label htmlFor={htmlFor} className="text-sm font-medium text-white">{children}</label>
      {info ? <SettingInfo label={children}>{info}</SettingInfo> : null}
      {status ? <span className="ms-auto flex min-w-0 items-center gap-1 text-xs">{status}</span> : null}
    </div>
  );
}

/**
 * A row that opens to show its controls: the stream key, badge lending, the
 * things most people set once. What is inside mounts on first open.
 */
export function SettingsFold({ children, defaultOpen = false, ...row }: Omit<SettingsRowProps, 'as' | 'onClick' | 'action' | 'wrapAction' | 'anchor'> & {
  defaultOpen?: boolean;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <div>
      <SettingsRow
        {...row}
        as="button"
        expanded={open}
        onClick={() => setOpen((v) => !v)}
        action={<ChevronDown aria-hidden className={cn('size-4 text-zinc-400 transition-transform duration-200 motion-reduce:transition-none', open && 'rotate-180')} />}
      />
      {open ? <div className="space-y-4 pb-2 pt-3 ps-8 duration-200 animate-in fade-in-0 motion-reduce:animate-none">{children}</div> : null}
    </div>
  );
}

interface SettingsRowProps {
  icon: ReactNode;
  title: ReactNode;
  /** What is true right now (an address, a count, a state), never what the title already says. */
  description?: ReactNode;
  /**
   * An "i" beside the title. Rare on purpose: only where someone could lose
   * money, privacy or their account, or could not guess from the name. If a
   * name needs explaining, fix the name.
   */
  info?: ReactNode;
  /** The control this row names. The whole row works it, and an "i" on the row keeps its own click. */
  htmlFor?: string;
  /** Set on a row that opens something below itself. */
  expanded?: boolean;
  action?: ReactNode;
  /** Let a wide control move below the description when the row is narrow. */
  wrapAction?: boolean;
  /**
   * `label` wraps a switch so the whole row toggles it; `button` makes the
   * whole row the action (Support links, copy-address) and gets a hover wash
   * that bleeds 8px past the text so the content column stays flush with the
   * non-interactive rows around it.
   */
  as?: 'div' | 'label' | 'button';
  onClick?: () => void;
  className?: string;
  disabled?: boolean;
  /** Search anchor — see src/lib/settings-search.ts. */
  anchor?: string;
}

/** A tap beside the control works it too. The title is its label already, and an "i" keeps its own tap. */
function workControl(event: MouseEvent<HTMLElement>, id: string) {
  const row = event.currentTarget;
  if (!row.contains(event.target as Node) || (event.target as Element).closest('button, a, input, label')) return;
  document.getElementById(id)?.click();
}

/** The "i" after a title. The hard space keeps it on the line of the title's last word. */
function TitleInfo({ name, className, children }: { name?: string; className?: string; children: ReactNode }) {
  return (
    <span className="whitespace-nowrap">
      {'\u00a0'}
      <span className={cn('ms-0.5 inline-flex h-5 whitespace-normal align-bottom', className)}><SettingInfo label={name}>{children}</SettingInfo></span>
    </span>
  );
}

/**
 * Shared alignment contract for settings rows.
 *
 * Icon and title share a 20px line, so the icon carries no offset. The action
 * is centred on the row: a 24px switch or a 36px button next to a one-line
 * title used to hang off the top edge, and next to a three-line description
 * it sat a full line above where the eye expects it.
 */
export function SettingsRow({
  icon,
  title,
  description,
  info,
  htmlFor,
  expanded,
  action,
  wrapAction = false,
  as: Component = 'div',
  onClick,
  className,
  disabled = false,
  anchor,
}: SettingsRowProps) {
  const titleId = useId();
  const interactive = Component === 'button';
  // Rows in a SettingsGroup share one height, so a switch, a button and a
  // plain chevron all sit on the same rhythm.
  const compact = useContext(InGroup);
  const name = typeof title === 'string' ? title : undefined;
  // A button cannot hold the "i" (a button too), so a tappable row with one is
  // a plain box with its own button stretched underneath.
  if (interactive && info) {
    return (
      <div
        data-setting-anchor={anchor}
        data-settings-row=""
        className={cn('relative -mx-2 grid min-h-9 w-[calc(100%+1rem)] grid-cols-[1.25rem_minmax(0,1fr)_auto] gap-x-3 px-2 text-left', description ? 'items-start py-1' : 'items-center', disabled && FADED, className)}
      >
        <button
          type="button"
          onClick={onClick}
          disabled={disabled}
          aria-labelledby={titleId}
          aria-expanded={expanded}
          data-setting-fold={expanded === undefined ? undefined : ''}
          className="absolute inset-0 rounded-xl transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/40 [@media(hover:hover)]:hover:bg-white/5"
        />
        <span className="pointer-events-none relative flex size-5 shrink-0 items-center justify-center text-zinc-500 [&_img]:size-5 [&_svg]:size-5">{icon}</span>
        <span className="pointer-events-none relative min-w-0">
          <span className="block break-words font-medium leading-5 text-white">
            <span id={titleId}>{title}</span>
            <TitleInfo name={name} className="pointer-events-auto">{info}</TitleInfo>
          </span>
          {description ? <span className="mt-0.5 block break-words text-sm leading-5 text-zinc-500">{description}</span> : null}
        </span>
        <span data-settings-action="" className="pointer-events-none relative ms-2 flex min-h-5 shrink-0 items-center self-center">{action}</span>
      </div>
    );
  }
  return (
    <Component
      data-setting-anchor={anchor}
      data-settings-row=""
      type={interactive ? 'button' : undefined}
      aria-expanded={interactive ? expanded : undefined}
      data-setting-fold={interactive && expanded !== undefined ? '' : undefined}
      onClick={onClick ?? (htmlFor ? (event: MouseEvent<HTMLElement>) => workControl(event, htmlFor) : undefined)}
      disabled={interactive ? disabled : undefined}
      className={cn(
        'w-full min-w-0 gap-x-3 text-left',
        compact && 'min-h-9',
        // One line centres on its control; more lines start level with the icon.
        description || wrapAction ? 'items-start' : 'items-center',
        wrapAction
          ? 'relative flex flex-wrap gap-y-2 ps-8'
          : 'grid grid-cols-[1.25rem_minmax(0,1fr)_auto]',
        interactive &&
          '-mx-2 w-[calc(100%+1rem)] rounded-xl px-2 transition-colors hover:bg-white/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/40',
        interactive && (compact ? 'py-1' : 'py-2'),
        (Component === 'label' || htmlFor) && 'cursor-pointer',
        // A row that is only locked while it saves does not fade: see Switch.
        !interactive && '[transition:opacity_150ms]',
        disabled ? cn('cursor-default', FADED, !interactive && '[transition-delay:700ms]') : undefined,
        className,
      )}
    >
      <span className={cn(
        'flex size-5 shrink-0 items-center justify-center text-zinc-500 [&_img]:size-5 [&_img]:shrink-0 [&_svg]:size-5 [&_svg]:shrink-0',
        wrapAction && 'absolute start-0 top-0',
      )}>
        {icon}
      </span>
      <span className={cn('min-w-0', wrapAction && 'flex-[1_1_12rem]')}>
        <span className="block break-words font-medium leading-5 text-white">
          {htmlFor ? <label htmlFor={htmlFor} className="cursor-pointer">{title}</label> : title}
          {info ? <TitleInfo name={name}>{info}</TitleInfo> : null}
        </span>
        {description ? (
          <span className="mt-0.5 block break-words text-sm leading-5 text-zinc-500">
            {description}
          </span>
        ) : null}
      </span>
      {action ? (
        <span data-settings-action="" className={cn(
          'flex min-h-5 items-center justify-end self-center',
          wrapAction ? 'ms-auto min-w-0 max-w-full' : 'ms-2 shrink-0',
        )}>
          {action}
        </span>
      ) : null}
    </Component>
  );
}
