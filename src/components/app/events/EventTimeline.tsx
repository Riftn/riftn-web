/**
 * Everything on Riftn that has a time, in one list: lives and Stages on now,
 * then planned Stages and events by day, then the events that just finished.
 */
import { useRef, useState, type ReactNode } from 'react';
import { ConfirmTick } from '@/components/ui/confirm-tick';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import Live from '@/components/ui/cut-icons/live';
import Lock from '@/components/ui/cut-icons/privacy';
import Mic from '@/components/ui/cut-icons/mic';
import Next from '@/components/ui/cut-icons/next';
import { PageSection } from '@/components/app/page-kit/PageKit';
import { useAuth } from '@/contexts/AuthContext';
import { useStageReminder } from '@/hooks/use-stage-reminders';
import { liveTargetPath } from '@/hooks/use-live-creators';
import type { CommunityEvent } from '@/hooks/use-events';
import type { LiveStream } from '@/types/feed.types';
import type { AudioSpace } from '@/types/audio-spaces.types';
import { dayName, type TimelineGroup, type TimelineItem } from '@/lib/event-timeline';
import { formatCount } from '@/lib/format-count';
import { personHandle, someone } from '@/lib/person-name';
import { useEventTranslation } from './EventTranslation';
import { GeneratedEventCover } from './GeneratedEventCover';
import { fitImage } from '@/lib/media-url';

type Item = TimelineItem<CommunityEvent, AudioSpace, LiveStream>;

/** Locked and mature lives are listed, but their picture stays on their own page. */
const isOpen = (stream: LiveStream) =>
  !stream.isLocked && !stream.isPPV && !stream.subscriberPlans?.length && (!stream.contentRating || stream.contentRating === 'safe');

const HAIRLINE = 'var(--kit-hairline, rgb(255 255 255 / 0.12))';

export function EventTimeline({ groups, now, onOpenEvent }: {
  groups: TimelineGroup<Item>[];
  now: number;
  onOpenEvent: (event: CommunityEvent) => void;
}) {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  if (!groups.length) return null;
  const words = {
    yesterday: t('events.yesterday', { defaultValue: 'Yesterday' }),
    today: t('events.today', { defaultValue: 'Today' }),
    tomorrow: t('events.tomorrow', { defaultValue: 'Tomorrow' }),
  };
  const clock = (at: number) => new Date(at).toLocaleTimeString(i18n.language, { hour: 'numeric', minute: '2-digit' });

  const row = (item: Item) => {
    if (item.kind === 'stream') {
      const name = personHandle({ username: item.stream.creatorUsername }, item.stream.streamer || someone());
      const by = t('events.streamBy', { defaultValue: 'Live by {{name}}', name });
      const title = item.stream.title?.trim();
      return (
        <Row key={item.key} lead={<Picture src={isOpen(item.stream) ? item.stream.thumbnail : null} icon={<Live className="h-5 w-5" />} />} title={title || by}
          detail={title ? by : ''}
          end={<End>{t('events.watch', { defaultValue: 'Watch' })}</End>}
          onClick={() => navigate(liveTargetPath({ kind: 'stream', id: String(item.stream.id) }))} />
      );
    }
    if (item.kind === 'stage') {
      const by = t('events.stageBy', { defaultValue: 'Stage by {{name}}', name: personHandle({ username: item.stage.host_username }, someone()) });
      return (
        <Row key={item.key} lead={<Picture src={item.stage.cover_image_url} icon={<Mic className="h-5 w-5" />} />} title={item.stage.title}
          detail={item.live ? by : `${clock(item.at)} · ${by}`}
          end={item.live ? <End>{t('events.listen', { defaultValue: 'Listen' })}</End> : undefined}
          after={item.live ? undefined : <Remind stageId={item.stage.id} />}
          path={`/stage/${item.stage.id}`} onClick={() => navigate(`/stage/${item.stage.id}`)} />
      );
    }
    return <EventRow key={item.key} event={item.event} past={item.past} time={clock(item.at)} onOpen={() => onOpenEvent(item.event)} />;
  };

  return (
    <div data-event-timeline data-kit-flat-skip className="flex flex-col">
      {groups.map((group, i) => {
        const on = group.day === 'now';
        return (
          <div key={`${group.day}-${i}`} className="relative ps-7 pb-4 last:pb-0">
            <span aria-hidden="true" className={`absolute start-2 top-1.5 h-2.5 w-2.5 rounded-full border-2 border-current ${on ? 'bg-current' : ''}`} />
            {i < groups.length - 1 ? <span aria-hidden="true" className="absolute bottom-0 start-3 top-5 w-px bg-current opacity-20" /> : null}
            <h2 data-on-scene data-scene-pane="note" className="mb-2 text-[14px] font-semibold">
              {on ? t('events.now', { defaultValue: 'Now' }) : dayName(group.day as number, now, words, i18n.language)}
            </h2>
            <PageSection><ul>{group.items.map(row)}</ul></PageSection>
          </div>
        );
      })}
    </div>
  );
}

function EventRow({ event, past, time, onOpen }: { event: CommunityEvent; past: boolean; time: string; onOpen: () => void }) {
  const { t } = useTranslation();
  const ref = useRef<HTMLButtonElement>(null);
  const translation = useEventTranslation(event.title, null, ref);
  const by = event.creator_username
    ? t('events.eventBy', { defaultValue: 'by {{name}}', name: personHandle({ username: event.creator_username }, someone()) })
    : null;
  const going = past
    ? t('events.wentCount', { defaultValue: '{{n}} went', n: formatCount(event.going_count) })
    : t('events.goingCount', { count: event.going_count, defaultValue: '{{count}} going' });
  return (
    <Row innerRef={ref} title={translation.title}
      detail={[time, by, event.going_count > 0 ? going : null].filter(Boolean).join(' · ')}
      badge={event.is_private ? <Lock className="h-3.5 w-3.5 shrink-0" aria-label={t('events.private')} /> : null}
      lead={<Picture src={event.cover_image_url} icon={<GeneratedEventCover event={event} variant="art" className="h-full w-full" />} />}
      end={<Next className="h-4 w-4 shrink-0 opacity-60 rtl:rotate-180" />}
      path={event.event_number != null ? `/app/events/${event.event_number}` : undefined}
      onClick={onOpen} />
  );
}

function Row({ lead, title, detail, badge, end, after, path, onClick, innerRef }: {
  lead: ReactNode; title: string; detail: string; badge?: ReactNode; end?: ReactNode;
  /** A control of its own, outside the row's button. */
  after?: ReactNode;
  /** The page the row leads to, for its right-click menu. */
  path?: string;
  onClick: () => void; innerRef?: React.Ref<HTMLButtonElement>;
}) {
  return (
    <li className="flex items-center gap-3 border-t border-white/10 py-3 first:border-t-0 first:pt-0 last:pb-0">
      <button ref={innerRef} type="button" data-item-menu={path} onClick={onClick} className="flex min-w-0 flex-1 items-center gap-3 text-start transition-transform active:scale-[0.98] [@media(hover:hover)]:hover:opacity-80">
        {lead}
        <span className="min-w-0 flex-1">
          <span className="flex items-center gap-1.5">{badge}<span className="line-clamp-2 break-words text-[14px] font-semibold leading-snug">{title}</span></span>
          {detail ? <span className="mt-0.5 block truncate text-[12px] opacity-80">{detail}</span> : null}
        </span>
        {end}
      </button>
      {after}
    </li>
  );
}

const End = ({ children }: { children: ReactNode }) => (
  <span className="shrink-0 rounded-[8px] px-3 py-1.5 text-[13px] font-semibold" style={{ boxShadow: `inset 0 0 0 1px ${HAIRLINE}` }}>{children}</span>
);

function Picture({ src, icon }: { src?: string | null; icon: ReactNode }) {
  return (
    <span className="flex h-14 w-20 shrink-0 items-center justify-center overflow-hidden rounded-[8px]" style={{ boxShadow: `inset 0 0 0 1px ${HAIRLINE}` }}>
      {src ? <img src={fitImage(src, 80)} alt="" loading="lazy" className="h-full w-full object-cover" /> : icon}
    </span>
  );
}

function Remind({ stageId }: { stageId: string }) {
  const { t } = useTranslation();
  const { isAuthenticated, openLoginModal } = useAuth();
  const { hasReminder, toggleReminder } = useStageReminder(stageId);
  const [cheer, setCheer] = useState(0);
  return (
    <button type="button" data-kit-chip data-size="sm" data-active={hasReminder} aria-pressed={hasReminder} className="shrink-0"
      onClick={() => {
        if (!isAuthenticated) return openLoginModal();
        if (!hasReminder) setCheer(taps => taps + 1);
        toggleReminder();
      }}>
      {hasReminder && <ConfirmTick cheer={cheer} />}
      {hasReminder ? t('events.reminderOn', { defaultValue: 'Reminder on' }) : t('events.remindMe', { defaultValue: 'Remind me' })}
    </button>
  );
}
