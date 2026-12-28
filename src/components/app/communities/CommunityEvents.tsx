import { useTranslation as _useCopy } from 'react-i18next';
import { useState } from 'react';
import Plus from "@/components/ui/cut-icons/add";

import { Button } from '@/components/ui/button';
import { useAuth } from '@/contexts/AuthContext';
import { useEvents } from '@/hooks/use-events';
import type { CommunityEvent } from '@/hooks/use-events';
import { EventCard } from '@/components/app/events/EventCard';
import { CreateEventDrawer } from '@/components/app/events/CreateEventDrawer';
import { EventDetailDrawer } from '@/components/app/events/EventDetailDrawer';
import { AppState } from '@/components/app/AppState';
import { upcomingCalendar } from '@/lib/community-calendar';
import { sessionLabels } from '@/lib/community-sessions';
import { dehubLinkFor } from '@/lib/dehub-links';
import { formatCount } from '@/lib/format-count';
import { LoadFailed } from '@/components/app/LoadFailed';

interface CommunityEventsProps {
  allowExport?: boolean;
  communityId: string;
  /** May file an event here at all: the community create_events right. */
  canCreate: boolean;
}

export function CommunityEvents({ communityId, canCreate, allowExport }: CommunityEventsProps) {
  const { t: _copy, i18n } = _useCopy();
  const { isAuthenticated, openLoginModal } = useAuth();
  const [createOpen, setCreateOpen] = useState(false);
  const [selectedEvent, setSelectedEvent] = useState<CommunityEvent | null>(null);
  const { data: events = [], isLoading, isLoadingError, refetch } = useEvents(communityId);

  const upcoming = events.filter(e => new Date(e.starts_at) >= new Date());
  const past = events.filter(e => new Date(e.starts_at) < new Date());
  const exportable = allowExport && upcoming.length > 0
    ? upcomingCalendar(upcoming, communityId, id => dehubLinkFor.event(id)) : null;
  const download = () => {
    const data = upcomingCalendar(events, communityId, id => dehubLinkFor.event(id));
    if (!allowExport || !data) return;
    const url = URL.createObjectURL(new Blob([data.ics], { type: 'text/calendar;charset=utf-8' }));
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = 'riftn-events.ics';
    document.body.appendChild(anchor);
    try { anchor.click(); } finally {
      anchor.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 30000);
    }
  };

  const handleCreate = () => {
    if (!isAuthenticated) { openLoginModal(); return; }
    setCreateOpen(true);
  };

  return (
    <div className="space-y-4">
      {canCreate && (
        <Button onClick={handleCreate} variant="outline" size="sm" className="rounded-xl border-white/10 text-white gap-1.5">
          <Plus className="w-4 h-4" />{_copy("copy.7a9f7d429145", { defaultValue: "Create event" })}</Button>
      )}

      {isLoading ? (
        <div className="space-y-3">
          {[1, 2].map(i => <div key={i} className="h-48 rounded-xl theme-skeleton animate-pulse" />)}
        </div>
      ) : isLoadingError && !events.length ? (
        <LoadFailed icon="events" onRetry={refetch} size="section" />
      ) : events.length === 0 ? (
        <AppState icon="events" title={_copy("copy.de54ef8dc9c2", { defaultValue: "No events yet" })} size="section" />
      ) : (
        <>
          {upcoming.length > 0 && (
            <div>
              <h3 className="text-xs font-medium text-zinc-500 mb-2">{_copy("copy.5f1a2542e4e4", { defaultValue: "Upcoming" })}</h3>
              {exportable && (
                <Button type="button" onClick={download} variant="outline" size="sm"
                  className="mb-3 h-auto whitespace-normal rounded-xl border-white/10 py-2 text-white">
                  {sessionLabels(i18n.language).download} · {formatCount(exportable.count)}
                </Button>
              )}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {upcoming.map(e => <EventCard key={e.id} event={e} onClick={() => setSelectedEvent(e)} />)}
              </div>
            </div>
          )}
          {past.length > 0 && (
            <div>
              <h3 className="text-xs font-medium text-zinc-500 mb-2 mt-4">{_copy("copy.ca1530e8d701", { defaultValue: "Past" })}</h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {past.map(e => <EventCard key={e.id} event={e} onClick={() => setSelectedEvent(e)} />)}
              </div>
            </div>
          )}
        </>
      )}

      <CreateEventDrawer open={createOpen} onOpenChange={setCreateOpen} communityId={communityId} />
      <EventDetailDrawer
        event={selectedEvent}
        open={!!selectedEvent}
        onOpenChange={(open) => { if (!open) setSelectedEvent(null); }}
      />
    </div>
  );
}
