/**
 * The next event, big, at the top of the Events page: its picture, a countdown
 * that ticks, who is going, and Going / Interested right there.
 */
import { Fragment, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Skeleton } from '@/components/ui/skeleton';
import { RollingCount } from '@/components/ui/rolling-count';
import MapPin from '@/components/ui/cut-icons/location';
import { KitButton, PageSection } from '@/components/app/page-kit/PageKit';
import { useAuth } from '@/contexts/AuthContext';
import { useEventRsvp, useToggleRsvp, type CommunityEvent } from '@/hooks/use-events';
import { useEventFaces } from '@/hooks/use-event-faces';
import { placeName, timeLeft } from '@/lib/event-timeline';
import { formatCount } from '@/lib/format-count';
import { personHandle, someone, initialOf } from '@/lib/person-name';
import { EventTranslateControl, useEventTranslation } from './EventTranslation';
import { GeneratedEventCover } from './GeneratedEventCover';
import { RsvpButtons } from './RsvpButtons';
import { ProfileFaceLink } from '@/components/app/ProfileFaceLink';
import { fitImage, isMdUp } from '@/lib/media-url';

export function NextEventHero({ event, onOpen, onStarted }: {
  event: CommunityEvent;
  onOpen: () => void;
  /** The countdown reached zero. */
  onStarted: () => void;
}) {
  const { t, i18n } = useTranslation();
  const { isAuthenticated, openLoginModal } = useAuth();
  const { data: rsvp } = useEventRsvp(event.id);
  const { data: faces = [], isPending: facesPending } = useEventFaces(event.id);
  // Their circles stand there from the start, so the numbers beside them don't slide along when they land.
  const seats = facesPending ? Math.min(5, (event.going_count || 0) + (event.interested_count || 0)) : 0;
  const toggle = useToggleRsvp();
  const ref = useRef<HTMLButtonElement>(null);
  const translation = useEventTranslation(event.title, null, ref);

  const starts = Date.parse(event.starts_at);
  const [started, setStarted] = useState(() => starts <= Date.now());
  const when = new Date(starts).toLocaleString(i18n.language, { weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
  // Paid events are joined from their own page, where the fee is explained.
  const paid = (event.gate_fee ?? 0) > 0;
  const mine = rsvp?.status === 'approved' ? 'going' : rsvp?.status;

  const answer = (status: 'going' | 'interested') => {
    if (!isAuthenticated) { openLoginModal(); return; }
    if (toggle.isPending) return;
    toggle.mutate({ eventId: event.id, status: mine === status ? 'remove' : status });
  };

  return (
    <PageSection flush className="overflow-hidden">
      <button ref={ref} type="button" data-next-event={event.id} onClick={onOpen} className="relative block h-56 w-full overflow-hidden text-start lg:h-72" data-on-media data-keep-dark>
        {event.cover_image_url
          ? <img src={fitImage(event.cover_image_url, isMdUp() ? 900 : 390)} alt="" className="h-full w-full object-cover" />
          : <GeneratedEventCover event={event} variant="art" className="h-full w-full" />}
        <span className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/25 to-transparent" />
        <span className="absolute inset-x-4 bottom-4 block">
          <span className="block text-[12px] font-semibold text-white">
            {started ? t('events.onNow', { defaultValue: 'On now' }) : t('events.nextUp', { defaultValue: 'Next up' })} · {when}
          </span>
          <span className="mt-1 line-clamp-2 block text-[20px] font-bold leading-tight text-white">{translation.title}</span>
          {event.location ? (
            <span className="mt-1.5 flex items-center gap-1 text-[12px] text-white">
              <MapPin className="h-3.5 w-3.5 shrink-0" /><span className="truncate">{placeName(event.location)}</span>
            </span>
          ) : null}
        </span>
      </button>
      <div className="flex flex-col gap-3 p-4">
        <EventTranslateControl translation={translation} />
        {started ? null : <Countdown until={starts} onDone={() => { setStarted(true); onStarted(); }} />}
        <div className="flex min-h-7 items-center gap-3">
          {faces.length ? (
            <span className="flex shrink-0">
              {faces.map((face, i) => {
                const name = personHandle({ username: face.username }, someone());
                return (
                  <ProfileFaceLink key={face.address} person={face} name={name}>
                    <Avatar className={`h-7 w-7 ${i ? '-ms-1' : ''}`} style={{ zIndex: faces.length - i }} title={name}>
                      <AvatarImage src={face.avatarUrl} alt="" className="object-cover" />
                      <AvatarFallback className="bg-zinc-700 text-[10px] text-white">{initialOf(name)}</AvatarFallback>
                    </Avatar>
                  </ProfileFaceLink>
                );
              })}
            </span>
          ) : seats ? (
            <span className="flex shrink-0" aria-hidden>
              {Array.from({ length: seats }, (_, i) => <Skeleton key={i} className={`h-7 w-7 rounded-avatar ${i ? '-ms-1' : ''}`} />)}
            </span>
          ) : null}
          <span className="text-[13px] tabular-nums opacity-80">
            {[
              event.going_count > 0 && <CountedWords words={t('events.goingCount', { count: event.going_count, defaultValue: '{{count}} going' })} value={event.going_count} />,
              event.interested_count > 0 && <CountedWords words={t('events.interestedCount', { count: event.interested_count, defaultValue: '{{count}} interested' })} value={event.interested_count} />,
            ].filter(Boolean).map((words, i) => <Fragment key={i}>{i > 0 && ' · '}{words}</Fragment>)}
          </span>
        </div>
        {paid ? (
          <KitButton className="w-full" onClick={onOpen}>{t('events.details')}</KitButton>
        ) : (
          <RsvpButtons
            mine={mine === 'going' || mine === 'interested' ? mine : null}
            labels={{ going: t('events.going'), interested: t('events.interested') }}
            onAnswer={answer}
          />
        )}
      </div>
    </PageSection>
  );
}

/** "2 going", with the number rolling when it moves. */
function CountedWords({ words, value }: { words: string; value: number }) {
  const shown = words.replace(String(value), formatCount(value));
  const at = shown.indexOf(formatCount(value));
  if (at < 0) return <>{shown}</>;
  return <>{shown.slice(0, at)}<RollingCount value={value} format={formatCount} />{shown.slice(at + formatCount(value).length)}</>;
}

/** Its own component, so the tick redraws four numbers and nothing else. */
function Countdown({ until, onDone }: { until: number; onDone: () => void }) {
  const { t } = useTranslation();
  const [now, setNow] = useState(() => Date.now());
  const done = useRef(onDone);
  useEffect(() => { done.current = onDone; });
  useEffect(() => {
    const id = window.setInterval(() => {
      setNow(Date.now());
      if (Date.now() >= until) { window.clearInterval(id); done.current(); }
    }, 1000);
    return () => window.clearInterval(id);
  }, [until]);
  const left = timeLeft(until, now);
  const all: [number, string][] = [
    [left.days, t('events.days', { defaultValue: 'Days' })],
    [left.hours, t('events.hours', { defaultValue: 'Hours' })],
    [left.minutes, t('events.minutes', { defaultValue: 'Min' })],
    [left.seconds, t('events.seconds', { defaultValue: 'Sec' })],
  ];
  // Seconds only mean something on the day itself.
  const parts = left.days > 0 ? all.slice(0, 3) : all.slice(1);
  return (
    <div role="timer" className="flex items-baseline gap-4">
      {parts.map(([value, label]) => (
        <p key={label} className="flex items-baseline gap-1">
          <span className="text-[22px] font-bold leading-tight tabular-nums">{value}</span>
          <span className="text-[13px] opacity-80">{label}</span>
        </p>
      ))}
    </div>
  );
}
