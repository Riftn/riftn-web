import { useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import Check from '@/components/ui/cut-icons/check';
import Clock from '@/components/ui/cut-icons/clock';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { isInForLater, type KeepTarget, type KeptNotification, type NotificationKeepActions } from '@/hooks/use-notification-keeps';
import { formatCount } from '@/lib/format-count';
import { localInputValue, reminderChoices, reminderWhen, type ReminderChoice } from '@/lib/reminder-times';

const CHOICE_LABEL: Record<ReminderChoice['key'], [string, string]> = {
  hour: ['notifications.remindHour', 'In 1 hour'],
  evening: ['notifications.remindEvening', 'This evening'],
  tomorrow: ['notifications.remindTomorrow', 'Tomorrow'],
  week: ['notifications.remindWeek', 'Next week'],
};

function useSetReminder(target: KeepTarget, actions: NotificationKeepActions) {
  const { t, i18n } = useTranslation();
  return async (at: Date) => {
    if (await actions.save(target, { remindAt: at })) {
      toast.success(t('notifications.reminderSet', { when: reminderWhen(at, i18n.language), defaultValue: 'Reminder set: {{when}}' }));
    }
  };
}

/** The times to pick from, as menu items. Used by the ⋯ menu and by Remind me on a row. */
export function ReminderItems({ target, actions, onDone }: {
  target: KeepTarget;
  actions: NotificationKeepActions;
  onDone: () => void;
}) {
  const { t, i18n } = useTranslation();
  const setReminder = useSetReminder(target, actions);
  const [choices] = useState(() => reminderChoices());
  const [custom, setCustom] = useState('');
  const customAt = custom ? new Date(custom) : null;
  const customReady = !!customAt && customAt.getTime() > Date.now();
  return (
    <>
      {choices.map(({ key, at }) => (
        <DropdownMenuItem key={key} data-reminder-choice={key} className="justify-between gap-6" onSelect={() => void setReminder(at)}>
          <span>{t(CHOICE_LABEL[key][0], CHOICE_LABEL[key][1])}</span>
          <span className="text-[13px] tabular-nums opacity-70">
            {key === 'week'
              ? reminderWhen(at, i18n.language)
              : new Intl.DateTimeFormat(i18n.language, { hour: 'numeric', minute: '2-digit' }).format(at)}
          </span>
        </DropdownMenuItem>
      ))}
      {/* Typing must not reach the menu: it moves focus by first letter. */}
      <form
        className="mt-1 flex items-center gap-2 px-2 py-1.5"
        onKeyDown={(event) => { if (event.key !== 'Escape') event.stopPropagation(); }}
        onSubmit={(event) => {
          event.preventDefault();
          if (!customReady) return;
          void setReminder(customAt!);
          onDone();
        }}
      >
        <input
          type="datetime-local"
          value={custom}
          min={localInputValue(new Date())}
          onChange={(event) => setCustom(event.target.value)}
          aria-label={t('notifications.remindPick', 'Pick a time')}
          data-reminder-custom
          className="h-9 min-w-0 flex-1 rounded-[10px] border border-current/20 bg-transparent px-2 text-[16px] text-inherit outline-none sm:text-[13px]"
        />
        <Button type="submit" size="sm" disabled={!customReady} className="h-9 rounded-[10px] px-3.5 text-[13px]">
          {t('notifications.remindSet', 'Set')}
        </Button>
      </form>
    </>
  );
}

/** The top of a row's ⋯ menu. `onRemind` swaps the menu to the times. */
export function KeepMenuItems({ target, actions, onRemind }: {
  target: KeepTarget;
  actions: NotificationKeepActions;
  onRemind: () => void;
}) {
  const { t } = useTranslation();
  const { keep } = target;
  const keepForLater = async () => {
    if (!(await actions.save(target, { kept: true }))) return;
    toast.success(t('notifications.keptToast', 'Kept at the top, in For later'), {
      action: {
        label: t('common.undo', 'Undo'),
        onClick: () => void (keep ? actions.save(target, { kept: false }) : actions.finish(target.rows[0].id)),
      },
    });
  };
  return (
    <>
      {keep && isInForLater(keep) && (
        <DropdownMenuItem onSelect={() => void actions.finish(keep.id)}>{t('notifications.keepDone', 'Done')}</DropdownMenuItem>
      )}
      {!keep?.kept && (
        <DropdownMenuItem data-keep-for-later onSelect={() => void keepForLater()}>
          {t('notifications.keepForLater', 'Keep for later')}
        </DropdownMenuItem>
      )}
      <DropdownMenuItem data-remind-me onSelect={(event) => { event.preventDefault(); onRemind(); }}>
        {keep?.remindAt ? t('notifications.changeReminder', 'Change reminder') : t('notifications.remindMe', 'Remind me')}
      </DropdownMenuItem>
      {keep?.remindAt && (
        <DropdownMenuItem onSelect={() => void actions.save(target, { remindAt: null })}>
          {t('notifications.cancelReminder', 'Cancel reminder')}
        </DropdownMenuItem>
      )}
    </>
  );
}

/** The line under a row that has a reminder: when it comes back, or that it has. */
export function ReminderNote({ keep }: { keep?: KeptNotification }) {
  const { t, i18n } = useTranslation();
  if (!keep?.remindAt && !keep?.remindedAt) return null;
  return (
    <p data-reminder-note className="mt-1 flex items-center gap-1.5 text-[13px] text-zinc-400">
      <Clock className="size-3.5 shrink-0" aria-hidden="true" />
      {keep.remindAt
        ? t('notifications.reminderAt', { when: reminderWhen(new Date(keep.remindAt), i18n.language), defaultValue: 'Reminder: {{when}}' })
        : t('notifications.reminded', 'You asked to be reminded')}
    </p>
  );
}

/** Done and Remind me, on every row in For later. */
export function ForLaterButtons({ target, actions }: { target: KeepTarget; actions: NotificationKeepActions }) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const { keep } = target;
  if (!keep) return null;
  const pill = 'relative flex h-[30px] items-center gap-1 rounded-[10px] px-3.5 text-[13px] font-semibold after:absolute after:-inset-x-1 after:-inset-y-[7px]';
  return (
    <div className="mt-2.5 flex flex-wrap gap-2" onClick={(event) => event.stopPropagation()} onPointerDown={(event) => event.stopPropagation()}>
      <button type="button" data-keep-done data-feed-pill="primary" className={pill} onClick={() => void actions.finish(keep.id)}>
        <Check className="size-3" aria-hidden="true" />{t('notifications.keepDone', 'Done')}
      </button>
      <DropdownMenu modal={false} open={open} onOpenChange={setOpen}>
        <DropdownMenuTrigger asChild>
          <button type="button" data-keep-remind data-keep-bento data-feed-pill="ghost" className={`${pill} border border-white/20 text-white`}>
            <Clock className="size-3.5" aria-hidden="true" />
            {keep.remindAt ? t('notifications.changeReminder', 'Change reminder') : t('notifications.remindMe', 'Remind me')}
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start" className="min-w-[230px]" onClick={(event) => event.stopPropagation()}>
          <ReminderItems target={target} actions={actions} onDone={() => setOpen(false)} />
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}

/** What was put aside, above the list. Rows fold in and out rather than jump. */
export function ForLaterSection({ keeps, inactive, children }: {
  keeps: KeptNotification[];
  /** Rows are being picked in the list below: these take no taps. */
  inactive?: boolean;
  children: (keep: KeptNotification) => ReactNode;
}) {
  const { t } = useTranslation();
  const reduced = useReducedMotion();
  const fold = {
    initial: reduced ? false as const : { height: 0, opacity: 0 },
    animate: { height: 'auto', opacity: 1 },
    exit: reduced ? undefined : { height: 0, opacity: 0 },
    transition: { duration: 0.24, ease: [0.25, 0.8, 0.25, 1] as const },
    style: { overflow: 'hidden' },
  };
  return (
    <AnimatePresence initial={false}>
      {keeps.length > 0 && (
        <motion.div key="for-later" {...fold} data-kit-flat-skip role="region" aria-label={t('notifications.forLater', 'For later')}>
          <div
            ref={(node) => { if (node) node.inert = !!inactive; }}
            data-page-bento data-kit-section data-notification-list data-for-later
            className="overflow-hidden"
          >
            <div className="flex items-center justify-between px-[18px] pb-1 pt-3 text-[13px] font-semibold text-white">
              <h2>{t('notifications.forLater', 'For later')}</h2>
              <span className="tabular-nums text-zinc-400">{formatCount(keeps.length)}</span>
            </div>
            <AnimatePresence initial={false}>
              {keeps.map((keep) => <motion.div key={keep.id} {...fold}>{children(keep)}</motion.div>)}
            </AnimatePresence>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
