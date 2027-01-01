import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import X from '@/components/ui/cut-icons/close';
import { ButtonLoader } from '@/components/app/DeHubLoader';
import { KitButton } from '@/components/app/page-kit/PageKit';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useAuth } from '@/contexts/AuthContext';
import { eventRemindersKey, useEventReminders } from '@/hooks/use-event-reminders';
import { MAX_REMINDER_TEXT, cancelReminder, sendReminder, type EventReminders, type ReminderAudience } from '@/lib/event-reminders';
import { ReminderAudiencePick, ReminderChip } from './EventReminderFields';

const localInput = (date: Date) => new Date(date.getTime() - date.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);

/** For hosts, on the event: a reminder in their own words, now or later. */
export function SendReminder({ eventId, hasCommunity, going, maybe }: {
  eventId: string; hasCommunity: boolean; /** People who would hear it, the host not counted. */ going: number; maybe: number;
}) {
  const { t, i18n } = useTranslation();
  const { walletAddress } = useAuth();
  const queryClient = useQueryClient();
  const { data } = useEventReminders(eventId, true);
  const [open, setOpen] = useState(false);
  const [text, setText] = useState('');
  const [later, setLater] = useState(false);
  const [at, setAt] = useState('');
  const [who, setWho] = useState<ReminderAudience>('going');
  const [busy, setBusy] = useState(false);
  if (!data || !walletAddress) return null;

  const count = who === 'members' ? null : who === 'maybe' ? going + maybe : going;
  const when = at ? new Date(at) : null;
  const ready = !busy && data.left > 0 && (!later || (!!when && when.getTime() > Date.now())) && (later || count !== 0);
  const keep = (next: EventReminders) => queryClient.setQueryData(eventRemindersKey(eventId), next);
  const run = async (work: () => Promise<void>) => {
    setBusy(true);
    try {
      await work();
    } catch (error) {
      toast.error((error as Error)?.message || t('common.somethingWentWrong', 'Something went wrong'));
    } finally {
      setBusy(false);
    }
  };
  const send = () => run(async () => {
    const next = await sendReminder(eventId, walletAddress, { text: text.trim(), who, ...(later && when ? { at: when.toISOString() } : {}) });
    keep(next);
    setText('');
    setAt('');
    setLater(false);
    setOpen(false);
    toast.success(later ? t('events.reminderOn') : t('events.sentToCount', { count: next.sent ?? 0, defaultValue: 'Sent to {{count}} people' }));
  });

  return (
    <div className="space-y-3" data-send-reminder>
      {data.notes.map((note) => (
        <div key={note.id} className="flex items-center gap-3">
          <div className="min-w-0 flex-1">
            <p className="text-sm text-white">{new Intl.DateTimeFormat(i18n.language, { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }).format(new Date(note.at))}</p>
            {note.text && <p className="truncate text-xs text-zinc-400">{note.text}</p>}
          </div>
          <button type="button" disabled={busy} aria-label={t('common.cancel')} className="-me-2 p-2 text-zinc-400 hover:text-white"
            onClick={() => run(async () => { keep(await cancelReminder(eventId, note.id)); })}>
            <X className="h-4 w-4" aria-hidden />
          </button>
        </div>
      ))}
      {!open ? (
        <KitButton variant="quiet" className="w-full" disabled={data.left < 1} onClick={() => setOpen(true)}>
          {t('events.sendReminder', 'Send a reminder')}
        </KitButton>
      ) : (
        <div className="space-y-3 border-t border-white/10 pt-4">
          <div>
            <Label htmlFor="event-reminder-text" className="text-zinc-400 text-xs">{t('events.sendReminder', 'Send a reminder')}</Label>
            <Input id="event-reminder-text" autoFocus value={text} maxLength={MAX_REMINDER_TEXT} onChange={(e) => setText(e.target.value)}
              placeholder={t('events.typeMessage')} className="mt-1 bg-white/5 border-white/10 text-white" />
          </div>
          <div>
            <Label className="text-zinc-400 text-xs">{t('staking.when', 'When')}</Label>
            <div className="mt-1 flex flex-wrap gap-2">
              <ReminderChip on={!later} onClick={() => setLater(false)}>{t('events.now')}</ReminderChip>
              <ReminderChip on={later} onClick={() => setLater(true)}>{t('notifications.remindPick', 'Pick a time')}</ReminderChip>
              {later && (
                <input type="datetime-local" value={at} min={localInput(new Date())} onChange={(e) => setAt(e.target.value)}
                  aria-label={t('notifications.remindPick', 'Pick a time')}
                  className="h-9 min-w-0 flex-1 rounded-lg border border-white/10 bg-white/5 px-2 text-[16px] text-white outline-none sm:text-sm" />
              )}
            </div>
          </div>
          <ReminderAudiencePick who={who} onChange={setWho} hasCommunity={hasCommunity} />
          <div className="flex gap-3">
            <KitButton variant="quiet" className="flex-1" onClick={() => setOpen(false)}>{t('events.cancel')}</KitButton>
            <KitButton className="flex-1" disabled={!ready} onClick={send}>
              {busy && <ButtonLoader />}
              {count && !later ? t('events.sendToCount', { count, defaultValue: 'Send to {{count}} people' }) : t('common.send', 'Send')}
            </KitButton>
          </div>
        </div>
      )}
    </div>
  );
}
