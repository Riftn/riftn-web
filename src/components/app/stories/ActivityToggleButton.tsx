import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Bell, BellRing, Check } from 'lucide-react';
import type { ActivityToggle } from './activity-play';
import { useStageReminder } from '@/hooks/use-stage-reminders';
import { useEventRsvp, useToggleRsvp } from '@/hooks/use-events';
import { useNotifyWhenLive } from '@/hooks/use-notify-when-live';
import { useAuth } from '@/contexts/AuthContext';

/** The main button when it is a switch: Remind me / Reminder set, I'm going / Going. */
export function ActivityToggleButton({ toggle }: { toggle: ActivityToggle }) {
  switch (toggle.type) {
    case 'stageReminder': return <StageReminder spaceId={toggle.spaceId} />;
    case 'notifyLive': return <NotifyLive creator={toggle.creator} name={toggle.name} />;
    case 'rsvp': return <Rsvp eventId={toggle.eventId} />;
  }
}

function Shell({ on, onClick, busy, children }: { on: boolean; onClick: () => void; busy?: boolean; children: React.ReactNode }) {
  return (
    <button type="button" data-sv-cta data-on={on ? 'true' : undefined} aria-pressed={on} disabled={busy} onClick={onClick}>
      {children}
    </button>
  );
}

function StageReminder({ spaceId }: { spaceId: string }) {
  const { t } = useTranslation();
  const { isAuthenticated, openLoginModal } = useAuth();
  const { hasReminder, toggleReminder, isToggling } = useStageReminder(spaceId);
  return (
    <Shell on={hasReminder} busy={isToggling} onClick={() => (isAuthenticated ? toggleReminder() : openLoginModal())}>
      {hasReminder ? <BellRing aria-hidden /> : <Bell aria-hidden />}
      {hasReminder ? t('stages.reminderSet', { defaultValue: 'Reminder set' }) : t('stages.remindMeShort', { defaultValue: 'Remind me' })}
    </Shell>
  );
}

function NotifyLive({ creator, name }: { creator: string; name?: string | null }) {
  const { t } = useTranslation();
  const notify = useNotifyWhenLive();
  const [on, setOn] = useState(false);
  return (
    <Shell on={on} onClick={() => { void notify(creator, name).then(() => setOn(true)); }}>
      {on ? <BellRing aria-hidden /> : <Bell aria-hidden />}
      {on ? t('stages.reminderSet', { defaultValue: 'Reminder set' }) : t('stages.remindMeShort', { defaultValue: 'Remind me' })}
    </Shell>
  );
}

function Rsvp({ eventId }: { eventId: string }) {
  const { t } = useTranslation();
  const { isAuthenticated, openLoginModal } = useAuth();
  const rsvp = useEventRsvp(eventId);
  const write = useToggleRsvp();
  const going = rsvp.data?.status === 'going' || rsvp.data?.status === 'approved';
  return (
    <Shell on={going} busy={write.isPending} onClick={() => {
      if (!isAuthenticated) return openLoginModal();
      write.mutate({ eventId, status: going ? 'remove' : 'going' });
    }}>
      {going && <Check aria-hidden />}
      {going ? t('stories.play.youreGoing', { defaultValue: "You're going" }) : t('stories.play.imGoing', { defaultValue: "I'm going" })}
    </Shell>
  );
}
