/** The banner an event gets when nobody added a picture (covers/GeneratedCover). */
import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { GeneratedCover, type CoverVariant } from '@/components/app/covers/GeneratedCover';
import { buildEventCover, type EventCoverSource } from '@/lib/event-cover';

export function GeneratedEventCover({ event, variant, className }: { event: EventCoverSource; variant?: CoverVariant; className?: string }) {
  const { t } = useTranslation();
  const cover = useMemo(
    () => buildEventCover(event),
    // Only the fields the banner reads.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [event.id, event.title, event.location, event.starts_at, event.creator_username],
  );
  return <GeneratedCover cover={cover} tag={t('profile.gridCard.event', { defaultValue: 'Event' })} variant={variant} className={className} />;
}
