/**
 * The outside of a private live: ask to join, wait with everyone else, or read
 * that it was a no. It stands where the player would and mounts none of it.
 *
 * Behind it is only ever the cover the streamer picked. A blurred frame of the
 * live would still show what is on it.
 */
import { useEffect, useState } from 'react';
import { initialOf } from '@/lib/person-name';
import { useNavigate } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import Lock from '@/components/ui/cut-icons/privacy';
import Clock from '@/components/ui/cut-icons/clock';
import X from '@/components/ui/cut-icons/close';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { cdnImage } from '@/lib/media-url';
import { useAuth } from '@/contexts/AuthContext';
import { askToJoinLive, leaveWaitingRoom, PRIVATE_LIVE_NOTE_MAX, type MyPrivateLive, type PrivateLiveView } from '@/lib/api/dehub/private-live';
import { formatCount } from '@/lib/format-count';
import { cn } from '@/lib/utils';
import { lockBodyScroll } from '@/lib/body-scroll-lock';
import { audienceAvatar, audienceName } from '../LiveAudienceSheet';
import { myPrivateLiveKey, useMyPrivateLive } from './use-private-live';
import './private-live.css';

/** Two rows of four: enough to see it is a room of people. */
const FACES = 8;

export interface PrivateLiveDoorProps {
  streamId?: string;
  view: PrivateLiveView;
  hostName: string;
  hostAvatar?: string;
  title?: string;
  cover?: string;
  /** The live is over; what is left behind the door is its replay. */
  ended?: boolean;
  /** Fill the phone screen. Otherwise it fills the box it is given. */
  fullScreen?: boolean;
  onClose?: () => void;
  /** The streamer said yes: load the live again, now with its video. */
  onOpened?: () => void;
}

export function PrivateLiveDoor({ streamId, view, hostName, hostAvatar, title, cover, ended, fullScreen, onClose, onOpened }: PrivateLiveDoorProps) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { isAuthenticated, walletAddress, openLoginModal } = useAuth();
  const { data: mine } = useMyPrivateLive(streamId, true);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);

  const status = mine?.status ?? view.status;
  const askNote = mine?.askNote ?? !!view.askNote;
  const opened = status === 'accepted' || status === 'host';

  useEffect(() => {
    if (opened) onOpened?.();
    // Asked again while the post still comes back shut (a read served just before the yes).
    if (!opened || !onOpened) return;
    const timer = window.setInterval(onOpened, 3_000);
    return () => window.clearInterval(timer);
  }, [opened, onOpened]);

  useEffect(() => {
    if (!fullScreen) return;
    return lockBodyScroll('private-live-door');
  }, [fullScreen]);

  const act = async (run: () => Promise<MyPrivateLive>) => {
    if (busy) return;
    setBusy(true);
    try {
      // A read already on its way would put the old answer back.
      await queryClient.cancelQueries({ queryKey: myPrivateLiveKey(streamId, walletAddress) });
      queryClient.setQueryData(myPrivateLiveKey(streamId, walletAddress), await run());
    } catch (error) {
      toast.error(error instanceof Error && error.message ? error.message : t('privateLive.failed', { defaultValue: 'That did not work. Try again.' }));
    } finally {
      setBusy(false);
    }
  };
  const ask = () => {
    if (!isAuthenticated || !walletAddress) { openLoginModal(); return; }
    if (streamId) void act(() => askToJoinLive(streamId, askNote ? note : undefined));
  };
  const leave = () => { if (streamId) void act(() => leaveWaitingRoom(streamId)); };
  const close = onClose ?? (() => { if (window.history.length > 1) navigate(-1); else navigate('/app'); });
  const openLives = () => {
    try { sessionStorage.setItem('home-feed-state', JSON.stringify({ tab: 'live' })); } catch { /* the feed still opens */ }
    window.dispatchEvent(new CustomEvent('switch-home-tab', { detail: 'live' }));
    navigate('/app');
  };
  const otherLives = (
    <Button type="button" variant="secondary" data-private-live-action onClick={openLives}>
      {t('privateLive.otherLives', { defaultValue: 'See other lives' })}
    </Button>
  );

  const waiting = status === 'waiting';
  const refused = status === 'declined' || status === 'removed';
  const over = !!ended && !refused && !opened;
  const faces = mine?.faces ?? [];
  const mineFirst = [...faces].sort((a, b) => Number(b.address?.toLowerCase() === walletAddress?.toLowerCase()) - Number(a.address?.toLowerCase() === walletAddress?.toLowerCase()));

  const heading = waiting && !over
    ? t('privateLive.inRoom', { defaultValue: "You're in the waiting room" })
    : refused
      ? t('privateLive.notThisTime', { defaultValue: 'Not this time' })
      : opened
        ? t('privateLive.letIn', { defaultValue: '{{name}} let you in', name: hostName })
        : t('privateLive.title', { defaultValue: "{{name}}'s private live", name: hostName });
  const line = opened
    ? t('privateLive.opening', { defaultValue: 'Opening the live' })
    : status === 'removed'
      ? t('privateLive.removed', { defaultValue: '{{name}} took you out of this live.', name: hostName })
      : status === 'declined'
        ? t('privateLive.declined', { defaultValue: "{{name}} didn't accept your request.", name: hostName })
        : over
          ? t('privateLive.over', { defaultValue: 'This live has ended. Only people who were let in can watch it again.' })
          : waiting
            ? t('privateLive.waitingLine', { defaultValue: 'Waiting now: {{formatted}}. The live opens here as soon as {{name}} lets you in.', formatted: formatCount(Math.max(1, mine?.waiting ?? 1)), name: hostName })
            : askNote
              ? t('privateLive.askLineNote', { defaultValue: 'Tell {{name}} who you are, then wait to be let in.', name: hostName })
              : t('privateLive.askLine', { defaultValue: 'Only people {{name}} lets in can watch.', name: hostName });

  const Badge = waiting ? Clock : refused ? X : Lock;

  return (
    <div
      data-private-live={status}
      data-keep-dark
      data-on-media
      data-no-navigate
      className={cn('private-live', fullScreen ? 'fixed inset-0 z-[55]' : 'absolute inset-0')}
      data-full={fullScreen || undefined}
      onClick={(event) => event.stopPropagation()}
    >
      <div className="private-live__cover" aria-hidden>
        {cover && <img src={cdnImage(cover, { width: 160 })} alt="" decoding="async" />}
      </div>

      {fullScreen && (
        <div className="private-live__top">
          <Avatar className="h-9 w-9 shrink-0 rounded-[10px]">
            <AvatarImage src={hostAvatar} alt="" />
            <AvatarFallback className="bg-zinc-700 text-sm font-semibold text-white">{initialOf(hostName)}</AvatarFallback>
          </Avatar>
          <span className="min-w-0 flex-1">
            <b>{hostName}</b>
            <i>{title || (ended ? t('privateLive.ended', { defaultValue: 'Ended' }) : t('privateLive.liveNow', { defaultValue: 'Live now' }))}</i>
          </span>
          <button type="button" data-media-icon aria-label={t('copy.7d9eb7acb13e', { defaultValue: 'Close' })} onClick={close}>
            <X className="h-5 w-5" />
          </button>
        </div>
      )}

      <div className="private-live__middle" role="status">
        {waiting && !over && mineFirst.length > 1 ? (
          <div className="private-live__faces">
            {mineFirst.slice(0, FACES).map((person) => (
              <Avatar key={person.address} data-me={person.address?.toLowerCase() === walletAddress?.toLowerCase() || undefined} title={audienceName(person)}>
                <AvatarImage src={audienceAvatar(person)} alt={audienceName(person)} />
                <AvatarFallback className="bg-zinc-700 text-sm font-semibold text-white">{initialOf(audienceName(person))}</AvatarFallback>
              </Avatar>
            ))}
          </div>
        ) : (
          <span className="private-live__host">
            <Avatar>
              <AvatarImage src={hostAvatar} alt={hostName} />
              <AvatarFallback className="bg-zinc-700 text-2xl font-semibold text-white">{initialOf(hostName)}</AvatarFallback>
            </Avatar>
            {!opened && <span className="private-live__badge"><Badge className="h-4 w-4" /></span>}
          </span>
        )}
        <h2>{heading}</h2>
        <p>{line}</p>
      </div>

      <div className="private-live__foot">
        {refused || over ? otherLives : waiting ? (
          <Button type="button" variant="secondary" data-private-live-action loading={busy} onClick={leave}>
            {t('privateLive.leave', { defaultValue: 'Leave the waiting room' })}
          </Button>
        ) : opened ? null : (
          <>
            {askNote && (
              <input
                type="text"
                value={note}
                maxLength={PRIVATE_LIVE_NOTE_MAX}
                enterKeyHint="send"
                onChange={(event) => setNote(event.target.value)}
                onKeyDown={(event) => { event.stopPropagation(); if (event.key === 'Enter' && !event.nativeEvent.isComposing) ask(); }}
                placeholder={t('privateLive.notePlaceholder', { defaultValue: 'Add a short note' })}
                aria-label={t('privateLive.notePlaceholder', { defaultValue: 'Add a short note' })}
              />
            )}
            <Button type="button" data-private-live-action="ask" loading={busy} disabled={!streamId} onClick={ask}>
              {t('privateLive.ask', { defaultValue: 'Ask to join' })}
            </Button>
          </>
        )}
      </div>
    </div>
  );
}

export default PrivateLiveDoor;
