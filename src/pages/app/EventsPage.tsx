import { useTranslation } from 'react-i18next';
import { Suspense, useEffect, useMemo, useState, type ReactNode } from 'react';
import Plus from "@/components/ui/cut-icons/add";

import { useAuth } from '@/contexts/AuthContext';
import { useEvents } from '@/hooks/use-events';
import type { CommunityEvent } from '@/hooks/use-events';
import { EventPlanner } from '@/components/app/events/EventPlanner';
import { EventCard } from '@/components/app/events/EventCard';
import { CreateEventDrawer } from '@/components/app/events/CreateEventDrawer';
import { lazyWithRetry } from '@/lib/lazy-with-retry';
import { NextEventHero } from '@/components/app/events/NextEventHero';
import { EventTimeline } from '@/components/app/events/EventTimeline';
import { useDeHubLive, DEFAULT_DEHUB_LIVE_QUERY_OPTIONS, mapApiLiveStreamToLocal } from '@/hooks/use-dehub-feed';
import { useLiveSpacesUnordered, useScheduledSpaces } from '@/contexts/StageContext';
import { buildTimeline, featuredEvent } from '@/lib/event-timeline';
import { SEOHead } from '@/components/SEOHead';
import { PageRowsLoading, IslandAction, KitButton, PageBody, PageEmpty, PageIsland, PageSection, PageTabs } from '@/components/app/page-kit/PageKit';

/** Holds the ticket payment and its wallet code, so it comes after the page. */
const EventDetailDrawer = lazyWithRetry(() =>
  import('@/components/app/events/EventDetailDrawer').then((module) => ({ default: module.EventDetailDrawer })));

type Filter = 'upcoming' | 'past' | 'my';

/**
 * The filter values are compared against, not printed — `filter === f` decides
 * which events load — so they stay English and map to keys where drawn. The
 * `capitalize` class that used to do the display casing is gone with them: a
 * CSS transform cannot translate a word.
 */
const FILTER_KEYS: Record<Filter, string> = {
  upcoming: 'events.filterUpcoming',
  past: 'events.filterPast',
  my: 'events.filterMine',
};

const NO_EVENTS: CommunityEvent[] = [];

/** How often the counts and the list catch up by themselves. */
const REFRESH_MS = 30_000;

export default function EventsPage() {
  const { t, i18n } = useTranslation();
  const { isAuthenticated, openLoginModal, walletAddress } = useAuth();
  const [filter, setFilter] = useState<Filter>('upcoming');
  const [createOpen, setCreateOpen] = useState(false);
  const [selectedEvent, setSelectedEvent] = useState<CommunityEvent | null>(null);
  // Kept once opened, so the drawer can slide away before it goes.
  const [everOpened, setEverOpened] = useState(false);
  if (selectedEvent && !everOpened) setEverOpened(true);
  useEffect(() => {
    const soon = window.setTimeout(() => void EventDetailDrawer.preload().catch(() => undefined), 2500);
    return () => window.clearTimeout(soon);
  }, []);

  const onUpcoming = filter === 'upcoming';
  const { data: events = [], isLoading, isError, refetch } = useEvents(null, filter, true, onUpcoming ? REFRESH_MS : false);

  const handleCreate = () => {
    if (!isAuthenticated) { openLoginModal(); return; }
    setCreateOpen(true);
  };

  return (
    <div className="min-h-screen">
      {/* noindex matches the edge: the worker classes /events as app chrome
          (noindex, follow). If events should rank later, flip BOTH here and in
          the worker (MARKETING_PAGES + sitemap) so the layers agree. */}
      <SEOHead
        title={t('events.seoTitle')}
        description={t('events.seoDescription')}
        url="https://riftn.com/events"
        image="https://riftn.com/og/events.jpg"
        noindex
      />

      <PageIsland
        className="mx-auto max-w-2xl"
        icon="events"
        title={t('events.title')}
        actions={
          <IslandAction label={t('events.createEvent')} onClick={handleCreate}>
            <Plus className="h-[18px] w-[18px]" />
          </IslandAction>
        }
        tabs={
          <PageTabs
            value={filter}
            onChange={setFilter}
            tabs={(['upcoming', 'past', 'my'] as Filter[]).map((f) => ({ id: f, label: t(FILTER_KEYS[f]) }))}
          />
        }
      />

      {/* Events grid */}
      <PageBody measure className="mx-auto">
        {isLoading ? (
          <div className="space-y-3">
            {[1, 2, 3].map((i) => (
              <div key={i} className="h-48 rounded-xl theme-skeleton animate-pulse" />
            ))}
          </div>
        ) : isError ? (
          <PageEmpty
            title={t('events.loadFailed')}
            action={<KitButton variant="quiet" onClick={() => refetch()}>{t('events.retry')}</KitButton>}
          />
        ) : onUpcoming ? (
          <Upcoming events={events} planner={events.length > 0 ? (
            <EventPlanner key={isAuthenticated ? walletAddress ?? 'member' : 'guest'} events={events} language={i18n.language} />
          ) : null} onOpen={setSelectedEvent} onCreate={handleCreate} />
        ) : events.length === 0 ? (
          <PageEmpty
            icon="events"
            title={t(filter === 'past' ? 'events.noPast' : 'events.noneCreated')}
            action={<KitButton onClick={handleCreate}>{t('events.createEvent')}</KitButton>}
          />
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {events.map((event) => (
              <EventCard
                key={event.id}
                event={event}
                onClick={() => setSelectedEvent(event)}
              />
            ))}
          </div>
        )}
      </PageBody>

      <CreateEventDrawer open={createOpen} onOpenChange={setCreateOpen} />
      {everOpened && <Suspense fallback={null}><EventDetailDrawer
        event={selectedEvent}
        open={!!selectedEvent}
        onOpenChange={(open) => { if (!open) setSelectedEvent(null); }}
      /></Suspense>}
    </div>
  );
}

/**
 * The next event up top, then one list of everything with a time: lives and
 * Stages on now, planned Stages and events, and what just finished.
 */
function Upcoming({ events, planner, onOpen, onCreate }: {
  events: CommunityEvent[];
  planner: ReactNode;
  onOpen: (event: CommunityEvent) => void;
  onCreate: () => void;
}) {
  const { t } = useTranslation();
  const { data: past = NO_EVENTS, isLoading: pastLoading } = useEvents(null, 'past');
  const { data: live, isLoading: liveLoading } = useDeHubLive(DEFAULT_DEHUB_LIVE_QUERY_OPTIONS);
  const liveStages = useLiveSpacesUnordered();
  const plannedStages = useScheduledSpaces();
  // Events move from "coming" to "on" to "over" while the page is open.
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), REFRESH_MS);
    return () => window.clearInterval(id);
  }, []);

  const streams = useMemo(
    () => (live?.pages ?? []).flatMap(page => (page.data ?? []).map(mapApiLiveStreamToLocal)).filter(stream => stream.isLive),
    [live],
  );
  const next = useMemo(() => featuredEvent(events, now), [events, now]);
  const groups = useMemo(
    // An event whose time came while this page was open is in the old list
    // until the next refresh, so finished ones are taken from both.
    () => buildTimeline({ events, past: [...past, ...events.filter(e => !past.some(p => p.id === e.id))], liveStages, plannedStages, streams, featuredId: next?.id, now }),
    [events, past, liveStages, plannedStages, streams, next, now],
  );

  const host = (
    <PageSection title={next ? t('events.hostTitle', { defaultValue: 'Host your own' }) : t('events.noUpcoming')}>
      <p className="mb-3 text-[13px] leading-snug opacity-80">{t('events.hostBody', { defaultValue: 'A Stage talk, a live, a watch party or a meetup.' })}</p>
      <KitButton variant={next ? 'quiet' : 'primary'} className="w-full" onClick={onCreate}>{t('events.createEvent')}</KitButton>
    </PageSection>
  );

  return (
    <>
      {next ? <NextEventHero key={next.id} event={next} onOpen={() => onOpen(next)} onStarted={() => setNow(Date.now())} /> : host}
      {planner ? <div className="pt-2">{planner}</div> : null}
      {pastLoading || liveLoading ? (
        <PageRowsLoading className="min-h-screen py-4" />
      ) : (
        <>
          <EventTimeline groups={groups} now={now} onOpenEvent={onOpen} />
          {next ? host : null}
        </>
      )}
    </>
  );
}
