import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { ArrowRight, Bell, Check, ChevronRight, Hand, Plus } from 'lucide-react';
import Gift from '@/components/ui/cut-icons/gifts';
import Send from '@/components/ui/cut-icons/send';
import { Button } from '@/components/ui/button';
import { TipModalLazy } from '@/components/app/modals/TipModalLazy';
import type { NftSheetTarget } from '@/components/app/nft-market/NftSheet';
import { useAuth } from '@/contexts/AuthContext';
import { useStage } from '@/contexts/StageContext';
import { useEventRsvp, useToggleRsvp } from '@/hooks/use-events';
import { useLiveChatMessages } from '@/hooks/use-livechat';
import { useNotifyWhenLive } from '@/hooks/use-notify-when-live';
import { useStageReminder } from '@/hooks/use-stage-reminders';
import { postComment } from '@/lib/api/dehub/comments';
import { streamChatRoomId, type LiveChatMessage } from '@/lib/api/dehub/livechat';
import { voteOnPost } from '@/lib/api/dehub/social';
import type { StoryAuthor } from '@/lib/api/dehub/stories';
import { formatReplayTime } from '@/lib/live-replay';
import { personName } from '@/lib/person-name';
import type { ActivityPlay, ActivityShow, ActivityToggle } from './activity-play';
import { MomentHeart, MomentShare } from './moment-icons';

const JackpotControl = lazy(() => import('@/components/app/jackpot/JackpotControl').then(m => ({ default: m.JackpotControl })));
const NftSheet = lazy(() => import('@/components/app/nft-market/NftSheet').then(m => ({ default: m.NftSheet })));

/**
 * What the reader is doing at the foot of an activity page. The viewer stops
 * its clock for all of them; `sheet` also drops it under the sheet it opened.
 */
export type ActivityFocus = 'typing' | 'sheet' | 'hold' | null;

interface Props {
  play: ActivityPlay;
  author: StoryAuthor;
  face: string | null;
  own: boolean;
  following: boolean;
  /** The replay playing in the page, for its scrubber. */
  video: HTMLVideoElement | null;
  onFocus: (focus: ActivityFocus) => void;
}

/**
 * The foot of an activity page: each kind gets the thing you would do there,
 * done in place. The picture above it opens the full page.
 */
export function ActivityControls(props: Props) {
  const { play, author, face, own, following, video, onFocus } = props;
  const show = play.show;
  if (play.live?.tokenId && play.kind === 'stream') return <LiveControl play={play} live={play.live} tokenId={play.live.tokenId} author={author} own={own} onFocus={onFocus} />;
  switch (show?.type) {
    case 'stage': return <StageControl spaceId={show.spaceId} play={play} onFocus={onFocus} />;
    case 'lobby': return <LobbyControl show={show} play={play} face={face} />;
    case 'replay': return <ReplayControl video={video} onFocus={onFocus} />;
    case 'mint': return <MintControl show={show} play={play} onFocus={onFocus} />;
    case 'jackpot': return <><Suspense fallback={<span className="flex-1" />}><JackpotControl onPress={play.main.run} fallback={play.main.label} /></Suspense>{play.share && <ShareKey path={play.share} />}</>;
    case 'post': if (play.heart) return <PostControl tokenId={play.heart} share={play.share} onFocus={onFocus} />;
  }
  switch (play.toggle?.type) {
    case 'rsvp': return <EventControl eventId={play.toggle.eventId} />;
    case 'stageReminder': return <StageReminder spaceId={play.toggle.spaceId} />;
    case 'notifyLive': return <LiveReminder toggle={play.toggle} following={following} />;
  }
  return (
    <>
      <button type="button" data-sv-field data-sv-act onClick={play.main.run}>{play.main.label}<ArrowRight aria-hidden /></button>
      {play.heart && <HeartKey tokenId={play.heart} />}
      {play.share && <ShareKey path={play.share} />}
    </>
  );
}

/** Likes the post behind the page. */
export function HeartKey({ tokenId }: { tokenId: string }) {
  const { t } = useTranslation();
  const { isAuthenticated, openLoginModal } = useAuth();
  const [on, setOn] = useState(false);
  const press = () => {
    if (!isAuthenticated) return openLoginModal();
    const next = !on;
    setOn(next);
    voteOnPost({ tokenId: Number(tokenId), voteType: 'for' }).catch(() => setOn(!next));
  };
  return (
    <button type="button" data-sv-key data-on={on ? 'true' : 'false'} onClick={press} aria-label={t('stories.like', { defaultValue: 'Like' })} aria-pressed={on}>
      <MomentHeart className="w-[22px] h-[22px]" filled={on} />
    </button>
  );
}

function ShareKey({ path }: { path: string }) {
  const { t } = useTranslation();
  const share = async () => {
    const url = new URL(path, window.location.origin).href;
    try {
      if (navigator.share) return await navigator.share({ url });
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') return;
    }
    try {
      await navigator.clipboard.writeText(url);
      toast.success(t('stories.linkCopied', { defaultValue: 'Link copied' }));
    } catch {
      toast.error(t('common.tryAgain', { defaultValue: 'Try again' }));
    }
  };
  return (
    <button type="button" data-sv-key onClick={() => void share()} aria-label={t('stories.share', { defaultValue: 'Share' })}>
      <MomentShare className="w-[22px] h-[22px]" />
    </button>
  );
}

/** One line to say something, with a send key while it is in use. */
function SayField({ placeholder, maxLength, onTyping, onSend, children }: {
  placeholder: string;
  maxLength: number;
  onTyping: (typing: boolean) => void;
  /** Rejects when the words did not go out; they stay in the field then. */
  onSend: (text: string) => Promise<void>;
  children: React.ReactNode;
}) {
  const { t } = useTranslation();
  const { isAuthenticated, openLoginModal } = useAuth();
  const [text, setText] = useState('');
  const [focused, setFocused] = useState(false);
  const [sending, setSending] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const busy = useRef(false);
  const using = focused || sending || !!text;
  const typing = useRef(onTyping);
  typing.current = onTyping;
  useEffect(() => { typing.current(focused || sending); }, [focused, sending]);

  const send = async () => {
    const words = text.trim();
    if (!words || busy.current) return;
    busy.current = true;
    setSending(true);
    try {
      await onSend(words);
      setText('');
      input.current?.blur();
    } catch {
      // The sender has said what went wrong.
    } finally {
      busy.current = false;
      setSending(false);
    }
  };
  if (!isAuthenticated) {
    return <><button type="button" data-sv-field data-sv-say onClick={() => openLoginModal()}>{placeholder}</button>{children}</>;
  }
  return (
    <>
      <input
        ref={input}
        data-sv-field
        value={text}
        maxLength={maxLength}
        readOnly={sending}
        enterKeyHint="send"
        autoComplete="off"
        placeholder={placeholder}
        aria-label={placeholder}
        onChange={e => setText(e.target.value)}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        onKeyDown={e => { if (e.key === 'Enter' && !e.nativeEvent.isComposing) void send(); }}
      />
      {using ? (
        <Button type="button" size="icon" data-sv-key data-sv-send onPointerDown={e => e.preventDefault()}
          onClick={() => void send()} disabled={!text.trim()} loading={sending} aria-label={t('stories.do.send', { defaultValue: 'Send' })}>
          {!sending && <Send className="!size-5" />}
        </Button>
      ) : children}
    </>
  );
}

type SendLine = (text: string) => Promise<unknown>;

/** In the live's chat room, from the first tap on the field. */
function ChatRoom({ tokenId, onReady }: { tokenId: number; onReady: (send: SendLine | null) => void }) {
  const { send } = useLiveChatMessages(streamChatRoomId(tokenId), { pageSize: 8 });
  useEffect(() => { onReady(send); return () => onReady(null); }, [send, onReady]);
  return null;
}

function LiveControl({ play, live, tokenId, author, own, onFocus }: { play: ActivityPlay; live: NonNullable<ActivityPlay['live']>; tokenId: number; author: StoryAuthor; own: boolean; onFocus: Props['onFocus'] }) {
  const { t } = useTranslation();
  const { user, walletAddress, isAuthenticated, openLoginModal } = useAuth();
  const queryClient = useQueryClient();
  const [inRoom, setInRoom] = useState(false);
  const [tipping, setTipping] = useState(false);
  const line = useRef<SendLine | null>(null);
  const [setLine] = useState(() => (send: SendLine | null) => { line.current = send; });
  const name = personName(author);

  const say = async (content: string) => {
    if (!line.current) throw new Error('chat room not ready');
    await line.current(content);
    // Straight into the lines floating over the picture; the next read replaces it.
    queryClient.setQueryData<LiveChatMessage[]>(['story-live-chat', live.streamId], rows => [{
      id: 'mine-' + Date.now(), type: 'text', content,
      sender: { address: walletAddress ?? '', username: user?.username, displayName: user?.displayName, avatarImageUrl: user?.avatarImageUrl },
    } as unknown as LiveChatMessage, ...(rows ?? [])]);
  };
  return (
    <>
      {inRoom && <ChatRoom tokenId={tokenId} onReady={setLine} />}
      <SayField
        placeholder={t('stories.do.sayTo', { name, defaultValue: 'Say something to {{name}}' })}
        maxLength={500}
        onTyping={typing => { if (typing) setInRoom(true); onFocus(typing ? 'typing' : null); }}
        onSend={say}
      >
        {!own && (
          <button type="button" data-sv-key aria-label={t('stories.do.gift', { defaultValue: 'Send a gift' })}
            onClick={() => { if (!isAuthenticated) return openLoginModal(); setTipping(true); onFocus('sheet'); }}>
            <Gift className="w-[22px] h-[22px]" />
          </button>
        )}
        {play.heart && <HeartKey tokenId={play.heart} />}
      </SayField>
      <OverViewer>
        <TipModalLazy open={tipping} onOpenChange={open => { setTipping(open); onFocus(open ? 'sheet' : null); }}
          creatorAddress={author.address} creatorName={name} tokenId={play.heart} liveGift />
      </OverViewer>
    </>
  );
}

/** A sheet opened from the page: what happens in it is not a tap or a swipe on the page. */
function OverViewer({ children }: { children: React.ReactNode }) {
  const stop = (e: React.SyntheticEvent) => e.stopPropagation();
  return (
    <div className="contents" onPointerDown={stop} onPointerMove={stop} onPointerUp={stop} onWheel={stop} onClick={stop}>
      {children}
    </div>
  );
}

/** Joins the stage in place, then puts the hand up. */
function StageControl({ spaceId, play, onFocus }: { spaceId: string; play: ActivityPlay; onFocus: Props['onFocus'] }) {
  const { t } = useTranslation();
  const { isAuthenticated, openLoginModal } = useAuth();
  const { currentSpace, myRole, hasRaisedHand, joinSpace, raiseHand, lowerHand } = useStage();
  const [asking, setAsking] = useState(false);
  const here = currentSpace?.id === spaceId;
  const speaking = here && !!myRole && myRole !== 'listener';
  const up = here && hasRaisedHand;

  useEffect(() => {
    if (!asking || !here || !myRole) return;
    setAsking(false);
    if (myRole === 'listener') void raiseHand();
  }, [asking, here, myRole, raiseHand]);
  // The page waits with whoever joined from it.
  const focus = useRef(onFocus);
  focus.current = onFocus;
  useEffect(() => { focus.current(asking || here ? 'hold' : null); }, [asking, here]);

  const press = async () => {
    if (!isAuthenticated) return openLoginModal();
    if (speaking) return play.main.run();
    if (up) return void lowerHand();
    setAsking(true);
    if (!here && !(await joinSpace(spaceId))) setAsking(false);
  };
  return (
    <>
      <button type="button" data-sv-field data-sv-act data-on={up ? 'true' : undefined} aria-pressed={up} disabled={asking} onClick={() => void press()}>
        {up ? <Check aria-hidden /> : <Hand aria-hidden />}
        {speaking ? t('stories.do.onStage', { defaultValue: "You're on stage" })
          : up ? t('stories.do.handUp', { defaultValue: 'Hand is up' })
          : t('stories.do.askToSpeak', { defaultValue: 'Ask to speak' })}
      </button>
      {play.share && <ShareKey path={play.share} />}
    </>
  );
}

const MAX_SEATS = 8;

/** The seats of the lobby: the next free one is yours. */
function LobbyControl({ show, play, face }: { show: Extract<ActivityShow, { type: 'lobby' }>; play: ActivityPlay; face: string | null }) {
  const { t } = useTranslation();
  const seats = Math.min(MAX_SEATS, Math.max(1, show.max));
  const taken = Math.min(seats, show.players);
  const full = show.players >= show.max;
  const label = full ? t('stories.do.lobbyFull', { defaultValue: 'Lobby full' }) : show.enter ?? t('stories.do.takeSeat', { defaultValue: 'Take a seat' });
  return (
    <button type="button" data-sv-seats disabled={full} onClick={show.seat ?? play.main.run} aria-label={label}>
      <span data-sv-foot-line>
        <b>{label}</b>
        <span>{t('stories.do.seats', { n: show.players, max: show.max, defaultValue: '{{n}} of {{max}}' })}</span>
      </span>
      <span data-sv-seat-row style={{ '--seats': seats } as React.CSSProperties}>
        {Array.from({ length: seats }, (_, i) => (
          <i key={i} data-seat={i < taken ? 'taken' : i === taken ? 'next' : 'free'}>
            {i === 0 && taken > 0 && face ? <img src={face} alt="" draggable={false} /> : i === taken ? <Plus aria-hidden /> : null}
          </i>
        ))}
      </span>
    </button>
  );
}

/** The replay's own timeline: slide to any moment of it. */
function ReplayControl({ video, onFocus }: { video: HTMLVideoElement | null; onFocus: Props['onFocus'] }) {
  const { t } = useTranslation();
  const [pos, setPos] = useState({ at: 0, of: 0 });
  const focus = useRef(onFocus);
  focus.current = onFocus;
  useEffect(() => {
    if (!video) return;
    const read = () => setPos({ at: video.currentTime, of: Number.isFinite(video.duration) ? video.duration : 0 });
    const ended = () => focus.current(null);
    read();
    const events = ['timeupdate', 'loadedmetadata', 'durationchange', 'seeking'] as const;
    events.forEach(name => video.addEventListener(name, read));
    video.addEventListener('ended', ended);
    return () => {
      events.forEach(name => video.removeEventListener(name, read));
      video.removeEventListener('ended', ended);
    };
  }, [video]);
  const at = pos.of ? Math.min(1, pos.at / pos.of) : 0;
  return (
    <div data-sv-scrub>
      <div data-sv-scrub-track style={{ '--at': at } as React.CSSProperties}>
        <span aria-hidden><i /></span>
        <em aria-hidden />
        <input
          type="range" min={0} max={Math.max(1, Math.floor(pos.of))} step={1} value={Math.floor(pos.at)} disabled={!pos.of}
          aria-label={t('stories.do.slideMoment', { defaultValue: 'Slide to any moment' })}
          aria-valuetext={formatReplayTime(pos.at)}
          onChange={e => {
            if (!video) return;
            const to = Number(e.target.value);
            // Whoever picks a moment is watching: the page stays until it ends.
            onFocus('hold');
            setPos(p => ({ ...p, at: to }));
            video.currentTime = to;
            void video.play().catch(() => {});
          }}
        />
      </div>
      <div data-sv-foot-line aria-hidden>
        <span>{formatReplayTime(pos.at)}</span>
        <span>{pos.of ? formatReplayTime(pos.of) : ''}</span>
      </div>
    </div>
  );
}

/** Slide across to collect; the sheet that opens asks before anything is paid. */
function MintControl({ show, play, onFocus }: { show: Extract<ActivityShow, { type: 'mint' }>; play: ActivityPlay; onFocus: Props['onFocus'] }) {
  const { t } = useTranslation();
  const [target, setTarget] = useState<NftSheetTarget | null>(null);
  const [opened, setOpened] = useState(false);
  const collect = () => {
    if (!show.nft) { onFocus(null); return play.main.run(); }
    setOpened(true);
    setTarget({ ...show.nft, name: play.title, image: show.image, postTokenId: show.postId });
    onFocus('sheet');
  };
  const label = t('stories.do.slideCollect', { defaultValue: 'Slide to collect' });
  return (
    <>
      <SlideKey label={show.price ? `${label} · ${show.price}` : label} onDone={collect} onHold={hold => onFocus(hold ? 'hold' : null)} />
      {opened && (
        <OverViewer>
          <Suspense fallback={null}>
            <NftSheet target={target} onClose={() => { setTarget(null); onFocus(null); }} />
          </Suspense>
        </OverViewer>
      )}
    </>
  );
}

const DONE_AT = 0.86;

function SlideKey({ label, onDone, onHold }: { label: string; onDone: () => void; onHold: (hold: boolean) => void }) {
  const track = useRef<HTMLDivElement>(null);
  const grip = useRef<{ x: number; room: number } | null>(null);
  const [at, setAt] = useState(0);
  const reached = useRef(0);
  const [moving, setMoving] = useState(false);
  const rtl = () => document.documentElement.dir === 'rtl';
  const down = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (!e.isPrimary || e.button !== 0 || !track.current) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    grip.current = { x: e.clientX, room: Math.max(1, track.current.clientWidth - e.currentTarget.offsetWidth - 8) };
    setMoving(true);
    onHold(true);
  };
  const move = (e: React.PointerEvent) => {
    if (!grip.current) return;
    const dx = (e.clientX - grip.current.x) * (rtl() ? -1 : 1);
    reached.current = Math.min(1, Math.max(0, dx / grip.current.room));
    setAt(reached.current);
  };
  const up = (released: boolean) => {
    if (!grip.current) return;
    const done = released && reached.current >= DONE_AT;
    reached.current = 0;
    grip.current = null;
    setMoving(false);
    setAt(0);
    if (done) onDone();
    else onHold(false);
  };
  return (
    <div ref={track} data-sv-slide data-moving={moving ? 'true' : undefined} style={{ '--at': at } as React.CSSProperties}>
      <i aria-hidden />
      <span aria-hidden>{label}</span>
      <button type="button" aria-label={label}
        onPointerDown={down} onPointerMove={move} onPointerUp={e => { move(e); up(true); }} onPointerCancel={() => up(false)}
        // Keys and screen readers press it; a finger or mouse has to slide it.
        onClick={e => { if (e.detail === 0) onDone(); }}>
        <ChevronRight aria-hidden />
      </button>
    </div>
  );
}

type Answer = 'going' | 'maybe' | 'no';

function EventControl({ eventId }: { eventId: string }) {
  const { t } = useTranslation();
  const { isAuthenticated, openLoginModal } = useAuth();
  const rsvp = useEventRsvp(eventId);
  const write = useToggleRsvp();
  const [picked, setPicked] = useState<Answer | null>(null);
  const status = rsvp.data?.status;
  const answer = picked ?? (status === 'going' || status === 'approved' ? 'going' : status === 'interested' ? 'maybe' : null);
  const pick = (next: Answer) => {
    if (!isAuthenticated) return openLoginModal();
    if (next === answer || write.isPending) return;
    const before = picked;
    setPicked(next);
    write.mutate({ eventId, status: next === 'going' ? 'going' : next === 'maybe' ? 'interested' : 'remove' }, { onError: () => setPicked(before) });
  };
  const options: [Answer, string][] = [
    ['going', t('stories.do.going', { defaultValue: 'Going' })],
    ['maybe', t('stories.do.maybe', { defaultValue: 'Maybe' })],
    ['no', t('stories.do.cant', { defaultValue: "Can't" })],
  ];
  return (
    <div data-sv-answer>
      {options.map(([key, label]) => (
        <button key={key} type="button" aria-pressed={answer === key} onClick={() => pick(key)}>
          {answer === key && <Check aria-hidden />}{label}
        </button>
      ))}
    </div>
  );
}

function RemindRow({ on, busy, detail, onClick }: { on: boolean; busy?: boolean; detail: string; onClick: () => void }) {
  const { t } = useTranslation();
  return (
    <button type="button" role="switch" aria-checked={on} data-sv-remind disabled={busy} onClick={onClick}>
      <Bell aria-hidden />
      <span><b>{t('stages.remindMeShort', { defaultValue: 'Remind me' })}</b><small>{detail}</small></span>
      <i aria-hidden />
    </button>
  );
}

function StageReminder({ spaceId }: { spaceId: string }) {
  const { t } = useTranslation();
  const { isAuthenticated, openLoginModal } = useAuth();
  const { hasReminder, toggleReminder, isToggling } = useStageReminder(spaceId);
  return <RemindRow on={hasReminder} busy={isToggling} detail={t('stories.do.beforeStart', { defaultValue: '10 minutes before it starts' })}
    onClick={() => (isAuthenticated ? toggleReminder() : openLoginModal())} />;
}

/** Followers are told when someone goes live, so this is on for whoever follows. */
function LiveReminder({ toggle, following }: { toggle: Extract<ActivityToggle, { type: 'notifyLive' }>; following: boolean }) {
  const { t } = useTranslation();
  const { isAuthenticated, openLoginModal } = useAuth();
  const notify = useNotifyWhenLive();
  const [asked, setAsked] = useState(false);
  return <RemindRow on={asked || following} detail={t('stories.do.whenLive', { defaultValue: 'When it goes live' })}
    onClick={() => { if (!isAuthenticated) return openLoginModal(); void notify(toggle.creator, toggle.name).then(() => setAsked(true)); }} />;
}

function PostControl({ tokenId, share, onFocus }: { tokenId: string; share?: string; onFocus: Props['onFocus'] }) {
  const { t } = useTranslation();
  const say = async (content: string) => {
    try {
      await postComment(tokenId, content);
      toast.success(t('stories.do.commented', { defaultValue: 'Comment posted' }));
    } catch (error) {
      toast.error(t('stories.commentFailed', { defaultValue: "Your comment didn't go up. Try again." }));
      throw error;
    }
  };
  return (
    <SayField placeholder={t('stories.do.comment', { defaultValue: 'Add a comment' })} maxLength={500}
      onTyping={typing => onFocus(typing ? 'typing' : null)} onSend={say}>
      <HeartKey tokenId={tokenId} />
      {share && <ShareKey path={share} />}
    </SayField>
  );
}
