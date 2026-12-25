import { useTranslation as _useCopy } from 'react-i18next';
import { useTranslation } from 'react-i18next';
import { useParams, useNavigate, useLocation } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { EventDetailDrawer } from '@/components/app/events/EventDetailDrawer';
import type { CommunityEvent } from '@/hooks/use-events';
import { Skeleton } from '@/components/ui/skeleton';
import { SEOHead } from '@/components/SEOHead';
import { KitButton, PageBody, PageEmpty, PageIsland } from '@/components/app/page-kit/PageKit';

export default function EventPage() {
  const { t: _copy } = _useCopy();
  const { t } = useTranslation();
  const { eventNumber } = useParams<{ eventNumber: string }>();
  const { state } = useLocation();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const num = eventNumber ? parseInt(eventNumber, 10) : NaN;

  const { data: event, isLoading, isError } = useQuery({
    queryKey: ['event-by-number', num],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('community_events')
        .select('*')
        .eq('event_number', num)
        .single();
      if (error) throw error;
      return data as CommunityEvent;
    },
    enabled: !isNaN(num),
    // Instant open from the events list: the ['events', …] caches already hold
    // the full row, so paint it immediately while the fetch runs behind it.
    placeholderData: () => {
      for (const query of queryClient.getQueryCache().findAll({ queryKey: ['events'] })) {
        const rows = query.state.data as CommunityEvent[] | undefined;
        const hit = rows?.find?.(e => e.event_number === num);
        if (hit) return hit;
      }
      return undefined;
    },
  });

  if (isLoading) {
    return (
      <div className="mx-auto w-full max-w-xl space-y-3 p-4" aria-busy="true">
        <Skeleton className="aspect-video w-full rounded-xl" />
        <Skeleton className="h-5 w-2/3" />
        <Skeleton className="h-3 w-1/3" />
      </div>
    );
  }

  // Bad number in the URL, missing event, or a failed fetch — without this
  // the closed drawer below renders nothing and the page is a dead blank.
  if (isNaN(num) || isError || !event) {
    return (
      <div className="min-h-screen">
        <PageIsland back onBack={() => navigate('/app/events')} title={t('events.title', 'Events')} />
        <PageBody>
          <PageEmpty
            icon="events"
            title={_copy("copy.6bee3b1fbad1", { defaultValue: "Event not found" })}
            action={<KitButton onClick={() => navigate('/app/events')}>{_copy("copy.8d71009f1092", { defaultValue: "Browse events" })}</KitButton>}
          />
        </PageBody>
      </div>
    );
  }

  return (
    <>
      {event && (
        <SEOHead
          title={_copy("copy.e8474fe0fb3e", { defaultValue: "{{value1}} | Riftn Events", value1: event.title })}
          description={(event.description || t('events.defaultSeoDescription')).slice(0, 155)}
          url={`https://riftn.com/app/events/${event.event_number}`}
          type="article"
        />
      )}
      <EventDetailDrawer
        event={event ?? null}
        open={!!event}
        onOpenChange={(open) => {
          if (open) return;
          if (state?.fromProfile) navigate(-1);
          else navigate('/app/events');
        }}
      />
    </>
  );
}
