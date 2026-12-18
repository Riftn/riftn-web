import { useRef } from 'react';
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
import { ThemedIcon } from '@/components/app/war/WarHudIcon';

interface EventCardProps {
  event: CommunityEvent;
  onClick: () => void;
}

export function EventCard({ event, onClick }: EventCardProps) {
  const { t } = useTranslation();
  const cardRef = useRef<HTMLButtonElement>(null);
  // The card shows the title only, so only the title is translated here.
  const translation = useEventTranslation(event.title, null, cardRef);
  const startDate = new Date(event.starts_at);
  const isPast = event.ends_at ? Date.parse(event.ends_at) <= Date.now() : startDate < new Date();
  const hasCover = !!event.cover_image_url;
  const privateBadge = event.is_private && (
    <div
      data-keep-dark={hasCover || undefined}
      className={cn(
        'flex items-center gap-1 px-1.5 py-0.5 rounded-md',
        hasCover ? 'absolute top-2 left-2 bg-black/60 backdrop-blur-sm' : 'bg-white/[0.06]',
      )}
    >
      <Lock className={cn('w-2.5 h-2.5', hasCover ? 'text-zinc-300' : 'text-zinc-400')} />
      <span className={cn('text-[9px] font-medium', hasCover ? 'text-zinc-300' : 'text-zinc-400')}>{t('events.private')}</span>
    </div>
  );

  return (
    <button
      ref={cardRef}
      onClick={onClick}
      className={cn(
        'w-full text-left rounded-xl border border-white/[0.08] overflow-hidden',
        'bg-white/[0.03] hover:bg-white/[0.06] transition-colors',
        isPast && 'opacity-60'
      )}
    >
      {/* Picture when there is one; otherwise a compact card with a themed tile */}
      {hasCover && (
        <div className="relative h-32">
          <img
            src={event.cover_image_url!}
            alt={event.title}
            className="w-full h-full object-cover"
            loading="lazy"
          />
          {privateBadge}
          <FriendsAtEvent eventId={event.id} mode="overlay" />
        </div>
      )}

      {/* Info */}
      <div className={cn('p-3', !hasCover && 'flex items-start gap-3')}>
        {!hasCover && (
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-lg bg-white/[0.06]">
            <ThemedIcon icon="events" alt="" className="h-7 w-7 object-contain" />
          </div>
        )}
        <div className="min-w-0 flex-1 space-y-1.5">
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
            <span className="flex items-center gap-1">
              <Users className="w-3 h-3" />
              {t('events.goingCount', { count: event.going_count })}
            </span>
            <span className="flex items-center gap-1">
              <Flame className="w-3 h-3" />
              {t('events.interestedCount', { count: event.interested_count })}
            </span>
            {(event.gate_fee ?? 0) > 0 && (
              <span className="flex items-center gap-1 ml-auto text-amber-400/80">
                <img src={dehubCoin} alt="" className="w-3.5 h-3.5" />
                {event.gate_fee}
              </span>
            )}
          </div>
          {!hasCover && (
            <div className="flex items-center gap-2 pt-0.5 empty:hidden">
              {privateBadge}
              <FriendsAtEvent eventId={event.id} mode="inline" />
            </div>
          )}
        </div>
      </div>
    </button>
  );
}
