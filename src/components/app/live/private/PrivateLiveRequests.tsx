/**
 * The streamer's side of a private live: how many are waiting, and one list to
 * let people in, turn them down, or take someone out again.
 */
import { useRef, useState } from 'react';
import { initialOf } from '@/lib/person-name';
import { useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import Lock from '@/components/ui/cut-icons/privacy';
import Check from '@/components/ui/cut-icons/check';
import X from '@/components/ui/cut-icons/close';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Drawer, DrawerContent, DrawerDescription, DrawerTitle, DrawerTrigger } from '@/components/ui/drawer';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { useAuth } from '@/contexts/AuthContext';
import { useIsMobile } from '@/hooks/use-mobile';
import { acceptAllPrivateLive, answerPrivateLive, type PrivateLiveAnswer, type PrivateLivePerson, type PrivateLiveRequests as Requests } from '@/lib/api/dehub/private-live';
import { formatCount } from '@/lib/format-count';
import { cn } from '@/lib/utils';
import { audienceAvatar, audienceName } from '../LiveAudienceSheet';
import { privateLiveRequestsKey, usePrivateLiveRequests } from './use-private-live';
import { PageRowsLoading } from '@/components/app/page-kit/PageRowsLoading';
import './private-live.css';

type Tab = 'waiting' | 'watching';

export function PrivateLiveList({ streamId, data, failed, onRetry }: { streamId: string; data?: Requests; failed?: boolean; onRetry?: () => void }) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const { walletAddress } = useAuth();
  const [tab, setTab] = useState<Tab>('waiting');
  // Who has an answer on its way. A ref as well: two taps land before a render.
  const pending = useRef(new Set<string>());
  const [, redraw] = useState(0);

  const run = async (id: string, call: () => Promise<Requests>) => {
    if (pending.current.has(id)) return;
    pending.current.add(id);
    redraw((n) => n + 1);
    const key = privateLiveRequestsKey(streamId, walletAddress);
    try {
      await queryClient.cancelQueries({ queryKey: key });
      queryClient.setQueryData(key, await call());
    } catch (error) {
      toast.error(error instanceof Error && error.message ? error.message : t('privateLive.failed', { defaultValue: 'That did not work. Try again.' }));
      void queryClient.invalidateQueries({ queryKey: key });
    } finally {
      pending.current.delete(id);
      redraw((n) => n + 1);
    }
  };
  const answer = (kind: PrivateLiveAnswer, person: PrivateLivePerson) => void run(person.address, () => answerPrivateLive(streamId, kind, person.address));

  const row = (person: PrivateLivePerson, group: Tab | 'declined') => {
    const name = audienceName(person);
    const busy = pending.current.has(person.address);
    return (
      <li key={person.address} data-busy={busy || undefined}>
        <Avatar className="h-9 w-9 shrink-0 rounded-[10px]">
          <AvatarImage src={audienceAvatar(person)} alt="" />
          <AvatarFallback className="bg-zinc-700 text-sm font-semibold text-white">{initialOf(name)}</AvatarFallback>
        </Avatar>
        <span className="private-list__who">
          <b>{name}</b>
          {person.note && <i title={person.note}>{person.note}</i>}
        </span>
        {group === 'waiting' && (
          <button type="button" disabled={busy} onClick={() => answer('decline', person)} aria-label={t('privateLive.declineName', { defaultValue: 'Decline {{name}}', name })} title={t('privateLive.decline', { defaultValue: 'Decline' })}>
            <X className="h-4 w-4" />
          </button>
        )}
        {group === 'watching' ? (
          <button type="button" data-word disabled={busy} onClick={() => answer('remove', person)} aria-label={t('privateLive.removeName', { defaultValue: 'Remove {{name}}', name })}>
            {t('privateLive.remove', { defaultValue: 'Remove' })}
          </button>
        ) : group === 'declined' ? (
          <button type="button" data-word disabled={busy} onClick={() => answer('accept', person)} aria-label={t('privateLive.acceptName', { defaultValue: 'Let {{name}} in', name })}>
            {t('privateLive.letInNow', { defaultValue: 'Let in' })}
          </button>
        ) : (
          <button type="button" data-yes disabled={busy} onClick={() => answer('accept', person)} aria-label={t('privateLive.acceptName', { defaultValue: 'Let {{name}} in', name })} title={t('privateLive.accept', { defaultValue: 'Accept' })}>
            <Check className="h-4 w-4" />
          </button>
        )}
      </li>
    );
  };

  const waiting = data?.waitingCount ?? 0;
  const watching = data?.watchingCount ?? 0;
  const people = data?.[tab] ?? [];
  const declined = tab === 'waiting' ? data?.declined ?? [] : [];

  return (
    <div className="private-list" data-private-live-list>
      <div className="private-list__head">
        <div role="tablist" aria-label={t('privateLive.people', { defaultValue: 'People' })}>
          {(['waiting', 'watching'] as const).map((id) => (
            <button key={id} type="button" role="tab" aria-selected={tab === id} onClick={() => setTab(id)}>
              {id === 'waiting' ? t('privateLive.tabWaiting', { defaultValue: 'Waiting' }) : t('privateLive.tabWatching', { defaultValue: 'Watching' })}
              <span>{formatCount(id === 'waiting' ? waiting : watching)}</span>
            </button>
          ))}
        </div>
        {tab === 'waiting' && waiting > 1 && (
          <button type="button" className="private-list__all" disabled={pending.current.has('all')} onClick={() => void run('all', () => acceptAllPrivateLive(streamId))}>
            {t('privateLive.acceptAll', { defaultValue: 'Accept all' })}
          </button>
        )}
      </div>
      <div className="private-list__body" data-vaul-no-drag data-drawer-pull>
        {!data ? (
          failed ? (
            <p>
              {t('privateLive.listFailed', { defaultValue: 'Could not load the list.' })}{' '}
              <button type="button" className="underline underline-offset-2" onClick={onRetry}>{t('common.retry', { defaultValue: 'Retry' })}</button>
            </p>
          ) : <PageRowsLoading rows={3} round oneLine className="py-2" />
        ) : people.length ? <ul>{people.map((person) => row(person, tab))}</ul> : (
          <p>{tab === 'waiting'
            ? t('privateLive.nobodyWaiting', { defaultValue: 'Nobody is waiting.' })
            : t('privateLive.nobodyWatching', { defaultValue: 'Nobody is in yet. Let someone in from Waiting.' })}</p>
        )}
        {declined.length > 0 && (
          <>
            <h4>{t('privateLive.turnedDown', { defaultValue: 'Not let in' })}</h4>
            <ul>{declined.map((person) => row(person, 'declined'))}</ul>
          </>
        )}
      </div>
    </div>
  );
}

/** The pill on the streamer's own live, and the list behind it. */
export function PrivateLiveRequestsButton({ streamId, className }: { streamId: string; className?: string }) {
  const { t } = useTranslation();
  const phone = useIsMobile();
  const [open, setOpen] = useState(false);
  const { data, isError, refetch } = usePrivateLiveRequests(streamId, true, open);
  const waiting = data?.waitingCount ?? 0;
  const list = <PrivateLiveList streamId={streamId} data={data} failed={isError} onRetry={() => void refetch()} />;
  const title = t('privateLive.people', { defaultValue: 'People' });
  const pill = (
    <button
      type="button"
      data-private-live-pill
      data-on-media
      aria-label={t('privateLive.openList', { defaultValue: 'Private live. Waiting: {{formatted}}', formatted: formatCount(waiting) })}
      className={cn('private-pill', className)}
    >
      <Lock className="h-3.5 w-3.5" />
      {t('privateLive.pill', { defaultValue: 'Private' })}
      {waiting > 0 && <b>{formatCount(waiting)}</b>}
    </button>
  );

  // The picture under the pill pauses on a tap, and nothing in here is for it.
  return (
    <span className="contents" data-no-navigate onClick={(event) => event.stopPropagation()}>
      {phone ? (
        <Drawer open={open} onOpenChange={setOpen}>
          <DrawerTrigger asChild>{pill}</DrawerTrigger>
          <DrawerContent column glass hideClose data-keep-dark data-on-media className="private-sheet h-[min(62dvh,34rem)] pb-[max(0.75rem,env(safe-area-inset-bottom))]">
            <div className="mx-auto mt-2.5 h-1 w-10 shrink-0 rounded-full bg-white/25" />
            <DrawerTitle className="sr-only">{title}</DrawerTitle>
            <DrawerDescription className="sr-only">{t('privateLive.nobodyWaiting', { defaultValue: 'Nobody is waiting.' })}</DrawerDescription>
            {list}
          </DrawerContent>
        </Drawer>
      ) : (
        <Popover open={open} onOpenChange={setOpen}>
          <PopoverTrigger asChild>{pill}</PopoverTrigger>
          <PopoverContent align="end" sideOffset={10} collisionPadding={16} aria-label={title} data-keep-dark data-on-media className="private-panel p-0">
            {list}
          </PopoverContent>
        </Popover>
      )}
    </span>
  );
}

/** Streaming from an encoder there is no picture to put a pill on: the list sits in the page. */
export function EncoderPrivateList({ streamId }: { streamId: string }) {
  const { data, isError, refetch } = usePrivateLiveRequests(streamId, true, true);
  return (
    <div data-keep-dark className="flex max-h-[360px] flex-col rounded-xl bg-zinc-900 pb-1">
      <PrivateLiveList streamId={streamId} data={data} failed={isError} onRetry={() => void refetch()} />
    </div>
  );
}
