import { useRef } from 'react';
import { walledRow } from '@/components/ErrorBoundary';
import { useTranslation } from 'react-i18next';
import { format, isSameDay } from 'date-fns';
import { EventTranslateControl, useEventTranslation } from './EventTranslation';
import { Flame } from "lucide-react";
import MapPin from "@/components/ui/cut-icons/location";
import Users from "@/components/ui/cut-icons/communities";
import Calendar from "@/components/ui/cut-icons/events";
import Lock from "@/components/ui/cut-icons/privacy";

import type { CommunityEvent } from '@/hooks/use-events';
import dehubCoin from '@/assets/dehub-coin.png';
import { cn } from '@/lib/utils';
import { FriendsAtEvent } from './FriendsAtEvent';
import { GeneratedEventCover } from './GeneratedEventCover';
import { fitImage } from '@/lib/media-url';

interface EventCardProps {
  event: CommunityEvent;
  onClick: () => void;
}

export const EventCard = walledRow(function EventCard({ event, onClick }: EventCardProps) {
  const { t } = useTranslation();
  const cardRef = useRef<HTMLButtonElement>(null);
  // The card shows the title only, so only the title is translated here.
  const translation = useEventTranslation(event.title, null, cardRef);
  const startDate = new Date(event.starts_at);
  const isPast = event.ends_at ? Date.parse(event.ends_at) <= Date.now() : startDate < new Date();

  return (
    <button
      ref={cardRef}
      data-item-menu={event.event_number != null ? `/app/events/${event.event_number}` : undefined} onClick={onClick}
      className={cn(
        'flex w-full flex-col items-stretch text-left rounded-xl border border-white/[0.08] overflow-hidden',
        'bg-white/[0.03] hover:bg-white/[0.06] transition-colors',
        isPast && 'opacity-60'
      )}
    >
      {/* The event's picture, or the banner drawn from its details */}
      <div className="relative h-32 shrink-0">
        {event.cover_image_url ? (
          <img
            src={fitImage(event.cover_image_url, 390)}
            alt={event.title}
            className="w-full h-full object-cover"
            loading="lazy"
          />
        ) : (
          <GeneratedEventCover event={event} />
        )}
        {event.is_private && (
          <div data-keep-dark className="absolute top-2 left-2 flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-black/60 backdrop-blur-sm">
            <Lock className="w-2.5 h-2.5 text-zinc-300" />
            <span className="text-[11px] font-medium text-zinc-300">{t('events.private')}</span>
          </div>
        )}
        <FriendsAtEvent eventId={event.id} mode="overlay" />
      </div>

      {/* Info */}
      <div className="p-3">
        <div className="min-w-0 space-y-1.5">
          <p className="text-xs text-zinc-400 flex items-center gap-1">
            <Calendar className="w-3 h-3" />
            {format(startDate, 'EEE, MMM d · h:mm a')}
            {event.ends_at && ` – ${format(new Date(event.ends_at), isSameDay(startDate, new Date(event.ends_at)) ? 'h:mm a' : 'MMM d, yyyy · h:mm a')}`}
          </p>
          <h3 className="font-semibold text-white text-sm line-clamp-2">{translation.title}</h3>
          <EventTranslateControl translation={translation} nested />
          {event.location && (
            <p className="text-xs text-zinc-400 flex items-center gap-1 truncate">
              <MapPin className="w-3 h-3 shrink-0" />
              {event.location}
            </p>
          )}
          <div className="flex items-center gap-3 text-xs text-zinc-500 pt-1">
            {event.going_count > 0 && <span className="flex items-center gap-1">
              <Users className="w-3 h-3" />
              {t('events.goingCount', { count: event.going_count })}
            </span>}
            {event.interested_count > 0 && <span className="flex items-center gap-1">
              <Flame className="w-3 h-3" />
              {t('events.interestedCount', { count: event.interested_count })}
            </span>}
            {(event.gate_fee ?? 0) > 0 && (
              <span className="flex items-center gap-1 ml-auto text-amber-400/80">
                <img src={dehubCoin} alt="" className="w-3.5 h-3.5" />
                {event.gate_fee}
              </span>
            )}
          </div>
        </div>
      </div>
    </button>
  );
}, (props) => props.event, 'EventCard');
