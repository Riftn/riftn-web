import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { Bell, Check, Hand } from 'lucide-react';
import Gift from '@/components/ui/cut-icons/gifts';
import Send from '@/components/ui/cut-icons/send';
import { Button } from '@/components/ui/button';
import { TipModalLazy } from '@/components/app/modals/TipModalLazy';
import { ConfirmTick } from '@/components/ui/confirm-tick';
import type { NftSheetTarget } from '@/components/app/nft-market/NftSheet';
import { useAuth } from '@/contexts/AuthContext';
import { useStage } from '@/contexts/StageContext';
import { useEventRsvp, useToggleRsvp } from '@/hooks/use-events';
import { useLiveChatMessages } from '@/hooks/use-livechat';
import { useNotifyWhenLive } from '@/hooks/use-notify-when-live';
import { useStageReminder } from '@/hooks/use-stage-reminders';
import { postComment } from '@/lib/api/dehub/comments';
import { streamChatRoomId, type LiveChatMessage } from '@/lib/api/dehub/livechat';
import { getPostReactions, reactToPost, voteOnPost } from '@/lib/api/dehub/social';
import { TRAY_POSITIVE_REACTIONS, type PostReaction } from '@/lib/reactions';
import { ReactionEmoji } from '@/components/app/cards/ReactionEmoji';
import type { StoryAuthor } from '@/lib/api/dehub/stories';
import { personName } from '@/lib/person-name';
import { tagWord } from './activity';
import { openWord, type ActivityPlay, type ActivityShow, type ActivityToggle } from './activity-play';
import { MomentHeart } from './moment-icons';
import { formatPrice } from '@/components/app/nft-market/NftCard';
import { fetchNft, isBuyable } from '@/lib/market/market-data';
import { priceNow } from '@/lib/market/seaport';
import { ppvTokenLabel } from '@/lib/token-label';

const EventDetailDrawer = lazy(() => import('@/components/app/events/EventDetailDrawer').then(m => ({ default: m.EventDetailDrawer })));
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
  onFocus: (focus: ActivityFocus) => void;
}

/**
 * The foot of an activity page, the same row on every kind: a glass bar with
 * the quick thing you would do there, done in place, and a white key that
 * opens the real page.
 */
export function ActivityControls(props: Props) {
  const { play, author, face, own, following, onFocus } = props;
  const show = play.show;
  if (play.live?.tokenId && play.kind === 'stream') return <LiveControl play={play} live={play.live} tokenId={play.live.tokenId} author={author} own={own} onFocus={onFocus} />;
  switch (show?.type) {
    case 'stage': return <StageControl spaceId={show.spaceId} play={play} onFocus={onFocus} />;
    case 'lobby': return <LobbyControl show={show} play={play} face={face} />;
    case 'replay': if (play.heart) return <PostControl play={play} tokenId={play.heart} giftTo={own ? undefined : author} onFocus={onFocus} />; break;
    case 'event': return <EventControl show={show} play={play} onFocus={onFocus} />;
    case 'mint': return <MintControl show={show} play={play} own={own} onFocus={onFocus} />;
    case 'post': if (play.heart) return <PostControl play={play} tokenId={play.heart} onFocus={onFocus} />;
  }
  switch (play.toggle?.type) {
    case 'rsvp': return <EventAnswers eventId={play.toggle.eventId} onFocus={onFocus} open={<OpenKey play={play} />} />;
    case 'stageReminder': return <StageReminder play={play} spaceId={play.toggle.spaceId} />;
    case 'notifyLive': return <LiveReminder play={play} toggle={play.toggle} following={following} />;
  }
  // Nothing to do in place: the key takes the whole row, with its full words.
  return <button type="button" data-sv-open data-wide onClick={play.main.run}>{play.main.label}</button>;
}

/** The white key: a word or two, the same size and place on every kind. */
export function OpenKey({ play, onClick, disabled, word }: { play: ActivityPlay; onClick?: () => void; disabled?: boolean; word?: string }) {
  const { t } = useTranslation();
  return (
    <button type="button" data-sv-open disabled={disabled} onClick={onClick ?? play.main.run} title={word ?? play.main.label}>
      {word ?? openWord(play.kind, t)}
    </button>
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

/** One tap on a face reacts to the post behind the page, a second tap takes it back. */
function QuickReactions({ tokenId }: { tokenId: string }) {
  const { t } = useTranslation();
  const { isAuthenticated, openLoginModal } = useAuth();
  // What you hold already: the server takes a reaction off when it is sent twice.
  const mine = useQuery({ queryKey: ['story-my-reaction', tokenId], queryFn: () => getPostReactions(tokenId), enabled: isAuthenticated, staleTime: 30_000, retry: false });
  const [picked, setPicked] = useState<PostReaction | null | undefined>(undefined);
  const busy = useRef(false);
  const held = picked === undefined ? mine.data?.myReaction ?? null : picked;
  const pick = async (reaction: PostReaction) => {
    if (!isAuthenticated) return openLoginModal();
    if (busy.current) return;
    busy.current = true;
    const before = picked;
    setPicked(held === reaction ? null : reaction);
    try {
      const answer = await reactToPost({ tokenId: Number(tokenId), reaction });
      if (answer?.currentReaction !== undefined) setPicked(answer.currentReaction);
    } catch {
      setPicked(before);
      toast.error(t('network.actionFailed', { defaultValue: "That didn't work. Try again." }));
    } finally {
      busy.current = false;
    }
  };
  return (
    <div data-sv-reactions role="group" aria-label={t('reactionInfo.title', { defaultValue: 'Reactions' })}>
      {TRAY_POSITIVE_REACTIONS.map(({ key, label }) => (
        <button key={key} type="button" aria-pressed={held === key} aria-label={t(`reactionInfo.labels.${key}`, { defaultValue: label })} onClick={() => void pick(key)}>
          <span aria-hidden><ReactionEmoji reaction={key} animate={held === key} /></span>
        </button>
      ))}
    </div>
  );
}

/** Opens the gifts for whoever made it. */
function GiftKey({ onOpen }: { onOpen: () => void }) {
  const { t } = useTranslation();
  const { isAuthenticated, openLoginModal } = useAuth();
  return (
    <button type="button" data-sv-key aria-label={t('stories.do.gift', { defaultValue: 'Send a gift' })} onClick={() => (isAuthenticated ? onOpen() : openLoginModal())}>
      <Gift className="w-[22px] h-[22px]" />
    </button>
  );
}

/** One line to say something, with a send key while it is in use. */
function SayField({ placeholder, label = placeholder, maxLength, onTyping, onSend, open, children }: {
  placeholder: string;
  label?: string;
  maxLength: number;
  onTyping: (typing: boolean) => void;
  /** Rejects when the words did not go out; they stay in the field then. */
  onSend: (text: string) => Promise<void>;
  /** The key beside the bar; it makes room for the send key while the bar is in use. */
  open: React.ReactNode;
  /** Quick keys inside the bar. */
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
    return <><div data-sv-bar><button type="button" data-sv-say aria-label={label} onClick={() => openLoginModal()}>{placeholder}</button>{children}</div>{open}</>;
  }
  return (
    <>
      <div data-sv-bar>
        <input
          ref={input}
          value={text}
          maxLength={maxLength}
          readOnly={sending}
          enterKeyHint="send"
          autoComplete="off"
          placeholder={placeholder}
          aria-label={label}
          onChange={e => setText(e.target.value)}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          onKeyDown={e => { if (e.key === 'Enter' && !e.nativeEvent.isComposing) void send(); }}
        />
        {!using && children}
      </div>
      {using ? (
        <Button type="button" size="icon" data-sv-key data-sv-send onPointerDown={e => e.preventDefault()}
          onClick={() => void send()} disabled={!text.trim()} loading={sending} aria-label={t('stories.do.send', { defaultValue: 'Send' })}>
          {!sending && <Send className="!size-5" />}
        </Button>
      ) : open}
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
  const { user, walletAddress } = useAuth();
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
        placeholder={t('hq.say', { defaultValue: 'Say something' })}
        label={t('stories.do.sayTo', { name, defaultValue: 'Say something to {{name}}' })}
        open={<OpenKey play={play} />}
        maxLength={500}
        onTyping={typing => { if (typing) setInRoom(true); onFocus(typing ? 'typing' : null); }}
        onSend={say}
      >
        {!own && <GiftKey onOpen={() => { setTipping(true); onFocus('sheet'); }} />}
        {play.heart && <HeartKey tokenId={play.heart} />}
      </SayField>
      <OverViewer>
        <TipModalLazy aboveMoment open={tipping} onOpenChange={open => { setTipping(open); onFocus(open ? 'sheet' : null); }}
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

/** Listens in on the stage in place, or joins and puts the hand up. */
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

  const [joining, setJoining] = useState(false);
  const join = async () => {
    if (!isAuthenticated) return openLoginModal();
    setJoining(true);
    try { await joinSpace(spaceId); } finally { setJoining(false); }
  };
  const press = async () => {
    if (!isAuthenticated) return openLoginModal();
    if (speaking) return play.main.run();
    if (up) return void lowerHand();
    setAsking(true);
    if (!here && !(await joinSpace(spaceId))) setAsking(false);
  };
  return (
    <>
      <button type="button" data-sv-bar data-on={up ? 'true' : undefined} aria-pressed={up} disabled={asking} onClick={() => void press()}>
        {up ? <Check aria-hidden /> : <Hand aria-hidden />}
        <b>{speaking ? t('stories.do.onStage', { defaultValue: "You're on stage" })
          : up ? t('stories.do.handUp', { defaultValue: 'Hand is up' })
          : t('stories.do.askToSpeak', { defaultValue: 'Ask to speak' })}</b>
      </button>
      {here ? <OpenKey play={play} word={t('stories.do.open', { defaultValue: 'Open' })} />
        : <OpenKey play={play} disabled={joining || asking} onClick={() => void join()} />}
    </>
  );
}

const MAX_SEATS = 6;

/** The seats of the lobby; Join takes the next free one. */
function LobbyControl({ show, play, face }: { show: Extract<ActivityShow, { type: 'lobby' }>; play: ActivityPlay; face: string | null }) {
  const { t } = useTranslation();
  const seats = Math.min(MAX_SEATS, Math.max(1, show.max));
  if (play.kind === 'square') return <button type="button" data-sv-open data-wide onClick={show.seat}>{play.main.label}</button>;
  const taken = Math.min(seats, show.players);
  const full = show.players >= show.max;
  const seated = (i: number) => show.faces ? show.faces[i] : i === 0 && face ? face : undefined;
  return (
    <>
      <div data-sv-bar data-seats={full ? undefined : 'true'}>
        {full ? <b>{t('stories.do.lobbyFull', { defaultValue: 'Lobby full' })}</b> : Array.from({ length: seats }, (_, i) => (
          <i key={i} aria-hidden data-seat={i < taken ? 'taken' : 'free'}>{i < taken && seated(i) ? <img src={seated(i)} alt="" draggable={false} /> : null}</i>
        ))}
      </div>
      <OpenKey play={play} disabled={full} onClick={show.seat} />
    </>
  );
}

/** For sale: the price beside Collect. Not for sale: the key says what you can do instead, make an offer. */
function MintControl({ show, play, own, onFocus }: { show: Extract<ActivityShow, { type: 'mint' }>; play: ActivityPlay; own: boolean; onFocus: Props['onFocus'] }) {
  const { t } = useTranslation();
  const [target, setTarget] = useState<NftSheetTarget | null>(null);
  const [opened, setOpened] = useState(false);
  const { nft } = show;
  // Same key as the sheet, so it opens on what is already here.
  const detail = useQuery({
    queryKey: ['nft-market', 'nft', nft?.chainId, nft?.contract, nft?.tokenId],
    queryFn: () => fetchNft(nft!.chainId, nft!.contract, nft!.tokenId),
    enabled: !!nft,
    staleTime: 15_000,
  });
  const listing = detail.data?.listings.find(isBuyable);
  const price = listing ? `${formatPrice(priceNow(listing), listing.currencyDecimals)} ${ppvTokenLabel(listing.currencySymbol)}` : show.price;
  const word = own ? t('stories.do.open', { defaultValue: 'Open' })
    : nft && !listing && !detail.isError ? t('nftMarket.makeOffer', { defaultValue: 'Make an offer' }) : undefined;
  const collect = () => {
    if (!show.nft) { onFocus(null); return play.main.run(); }
    setOpened(true);
    setTarget({ ...show.nft, name: play.title, image: show.image, postTokenId: show.postId, start: 'offerUnlisted' });
    onFocus('sheet');
  };
  return (
    <>
      {price || !play.second
        ? <div data-sv-bar><b>{price ?? tagWord('mint', t)}</b></div>
        : <button type="button" data-sv-bar onClick={play.second.run}><b>{play.second.label}</b></button>}
      <OpenKey play={play} onClick={collect} word={word} />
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

type Answer = 'going' | 'maybe' | 'no';
const ANSWERS: Answer[] = ['going', 'maybe', 'no'];
const RSVP = { going: 'going', maybe: 'interested', no: 'remove' } as const;
/** How long the page waits after Going, so the tick and the new number are seen. */
const CHEER_MS = 1600;

/** Answer in the bar, or the entry fee when there is one; Open shows the whole event over the page. */
function EventControl({ show, play, onFocus }: { show: Extract<ActivityShow, { type: 'event' }>; play: ActivityPlay; onFocus: Props['onFocus'] }) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const [opened, setOpened] = useState(false);
  const { event } = show;
  const view = event ? () => { setOpened(true); setOpen(true); onFocus('sheet'); } : undefined;
  const key = <OpenKey play={play} onClick={view} />;
  return (
    <>
      {play.toggle?.type === 'rsvp' ? <EventAnswers eventId={show.eventId} onFocus={onFocus} open={key} /> : (
        <>
          <div data-sv-bar><b>{event && event.gate_fee > 0 ? `${t('tokenEntry.fee')} · ${event.gate_fee.toLocaleString(undefined, { maximumFractionDigits: 3 })}` : tagWord('event', t)}</b></div>
          {key}
        </>
      )}
      {opened && event && (
        <OverViewer>
          <Suspense fallback={null}>
            <EventDetailDrawer event={event} open={open} onOpenChange={next => { setOpen(next); onFocus(next ? 'sheet' : null); }} />
          </Suspense>
        </OverViewer>
      )}
    </>
  );
}

function EventAnswers({ eventId, onFocus, open }: { eventId: string; onFocus: Props['onFocus']; /** The key beside the bar. */ open: React.ReactNode }) {
  const { t } = useTranslation();
  const { isAuthenticated, openLoginModal } = useAuth();
  const rsvp = useEventRsvp(eventId);
  const write = useToggleRsvp();
  const [picked, setPicked] = useState<Answer | 'none' | null>(null);
  // Where the filled answer was last, so it fades out in place when it is taken back.
  const [seat, setSeat] = useState(0);
  const [cheer, setCheer] = useState(0);
  const [fills, setFills] = useState(0);
  const waiting = useRef(0);
  useEffect(() => () => window.clearTimeout(waiting.current), []);
  const status = rsvp.data?.status;
  const answer = picked === 'none' ? null : picked ?? (status === 'going' || status === 'approved' ? 'going' : status === 'interested' ? 'maybe' : null);
  const pick = (next: Answer) => {
    if (!isAuthenticated) return openLoginModal();
    if (write.isPending) return;
    const before = picked;
    // Tapping your answer again takes it back.
    const undo = next === answer;
    if (undo) setSeat(ANSWERS.indexOf(next));
    else if (!answer) setFills(n => n + 1);
    setPicked(undo ? 'none' : next);
    if (next === 'going' && !undo) {
      setCheer(n => n + 1);
      onFocus('hold');
      window.clearTimeout(waiting.current);
      waiting.current = window.setTimeout(() => onFocus(null), CHEER_MS);
    }
    if (undo && next === 'no') return;
    write.mutate({ eventId, status: undo ? 'remove' : RSVP[next], open: true }, { onError: () => setPicked(before) });
  };
  const words: Record<Answer, string> = {
    going: t('stories.do.going', { defaultValue: 'Going' }),
    maybe: t('stories.do.maybe', { defaultValue: 'Maybe' }),
    no: t('stories.do.cant', { defaultValue: "Can't" }),
  };
  return (
    <>
      <div data-sv-bar data-answers>
        <i key={fills} data-sv-answer data-off={answer ? undefined : ''} style={{ '--at': answer ? ANSWERS.indexOf(answer) : seat } as React.CSSProperties} aria-hidden />
        {ANSWERS.map(key => (
          <button key={key} type="button" aria-pressed={answer === key} onClick={() => pick(key)}>
            {key === 'going' && answer === key && <ConfirmTick cheer={cheer} />}<b>{words[key]}</b>
          </button>
        ))}
      </div>
      {open}
    </>
  );
}

function RemindRow({ play, on, detail, onClick }: { play: ActivityPlay; on: boolean; detail: string; onClick: () => void }) {
  const { t } = useTranslation();
  const [cheer, setCheer] = useState(0);
  return (
    <>
      <button type="button" role="switch" aria-checked={on} title={detail} data-sv-bar
        onClick={() => { if (!on) setCheer(taps => taps + 1); onClick(); }}>
        {on ? <ConfirmTick cheer={cheer} /> : <Bell aria-hidden />}
        <b>{t('stages.remindMeShort', { defaultValue: 'Remind me' })}</b>
        <i data-sv-switch aria-hidden />
      </button>
      <OpenKey play={play} />
    </>
  );
}

function StageReminder({ play, spaceId }: { play: ActivityPlay; spaceId: string }) {
  const { t } = useTranslation();
  const { isAuthenticated, openLoginModal } = useAuth();
  const { hasReminder, toggleReminder } = useStageReminder(spaceId);
  return <RemindRow play={play} on={hasReminder} detail={t('stories.do.beforeStart', { defaultValue: '10 minutes before it starts' })}
    onClick={() => (isAuthenticated ? toggleReminder() : openLoginModal())} />;
}

/** Followers are told when someone goes live, so this is on for whoever follows. */
function LiveReminder({ play, toggle, following }: { play: ActivityPlay; toggle: Extract<ActivityToggle, { type: 'notifyLive' }>; following: boolean }) {
  const { t } = useTranslation();
  const { isAuthenticated, openLoginModal } = useAuth();
  const notify = useNotifyWhenLive();
  const [asked, setAsked] = useState(false);
  return <RemindRow play={play} on={asked || following} detail={t('stories.do.whenLive', { defaultValue: 'When it goes live' })}
    onClick={() => {
      if (!isAuthenticated) return openLoginModal();
      setAsked(true);
      void notify(toggle.creator, toggle.name).then(on => { if (!on) setAsked(false); });
    }} />;
}

/** Quick reactions, a reply and a gift for the post behind the page: a post, or the replay of a live. */
function PostControl({ play, tokenId, giftTo, onFocus }: { play: ActivityPlay; tokenId: string; giftTo?: StoryAuthor; onFocus: Props['onFocus'] }) {
  const { t } = useTranslation();
  const [tipping, setTipping] = useState(false);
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
    <>
      <QuickReactions tokenId={tokenId} />
      <SayField placeholder={t('stories.do.comment', { defaultValue: 'Add a comment' })} maxLength={500} open={<OpenKey play={play} />}
        onTyping={typing => onFocus(typing ? 'typing' : null)} onSend={say}>
        {giftTo && <GiftKey onOpen={() => { setTipping(true); onFocus('sheet'); }} />}
      </SayField>
      {giftTo && (
        <OverViewer>
          <TipModalLazy aboveMoment open={tipping} onOpenChange={open => { setTipping(open); onFocus(open ? 'sheet' : null); }}
            creatorAddress={giftTo.address} creatorName={personName(giftTo)} tokenId={tokenId} />
        </OverViewer>
      )}
    </>
  );
}
