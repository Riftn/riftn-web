/**
 * Debates board — /debates
 *
 * Each debate is a topic with two sides. People put their face on the side
 * they will argue (or offer to moderate, when the debate wants a moderator).
 * Tap someone on the other side to challenge them; when they accept, a Stage
 * is set up with both of you as speakers, now or at a time they pick. Each
 * debate picks its own options: a moderator, a time limit, audience votes.
 * `?debate=<id>` opens one debate on its own.
 *
 * Rules live in supabase/migrations/20261130200000_debates_board.sql.
 */
import { useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { SEOHead } from '@/components/SEOHead';
import { KitButton, PageBody, PageEmpty, PageIsland, PageSection } from '@/components/app/page-kit/PageKit';
import { ThemedIcon } from '@/components/app/war/WarHudIcon';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Switch } from '@/components/ui/switch';
import { useAuth } from '@/contexts/AuthContext';
import { formatCount } from '@/lib/format-count';
import { buildAvatarCdnFallbackUrl, buildAvatarUrl } from '@/lib/media-url';
import {
  TIME_LIMITS, answerChallenge, cancelChallenge, challengeDebater, createDebate, loadDebateBoard,
  persistableAvatar, removeDebate, setDebateSide, voteDebate,
  type Debate, type DebateBoard, type DebateMatch, type DebateSide, type DebateVolunteer, type Me, type VolunteerSide,
} from '@/lib/debates';

const PAGE_URL = 'https://riftn.com/debates';
const OG_IMAGE = 'https://riftn.com/og/debates.jpg';
const INPUT = 'h-11 w-full rounded-[10px] border border-white/10 bg-white/5 px-3 text-[16px] outline-none';

type Person = { wallet: string; username: string | null; avatar: string | null };

const nameOf = (p: Person) => (p.username ? `@${p.username}` : `${p.wallet.slice(0, 6)}…`);
const errorText = (e: unknown) => (e instanceof Error ? e.message : String(e));

function Face({ person, size = 'h-9 w-9' }: { person: Person; size?: string }) {
  const [failed, setFailed] = useState(false);
  const src = failed
    ? buildAvatarCdnFallbackUrl(person.wallet, person.avatar ?? undefined)
    : (person.avatar ? buildAvatarUrl(person.wallet, person.avatar) || person.avatar : buildAvatarCdnFallbackUrl(person.wallet));
  return (
    <Avatar className={`${size} shrink-0`}>
      {src ? <AvatarImage src={src} alt="" onError={() => setFailed(true)} /> : null}
      <AvatarFallback className="bg-zinc-700 text-xs text-white">{nameOf(person).replace('@', '').charAt(0).toUpperCase()}</AvatarFallback>
    </Avatar>
  );
}

function share(url: string, title: string, copied: string) {
  const nav = navigator as Navigator & { share?: (d: ShareData) => Promise<void> };
  if (nav.share) {
    void nav.share({ url, title }).catch(() => undefined);
    return;
  }
  void navigator.clipboard?.writeText(url).then(() => toast.success(copied));
}

/** "Live now", "Starts Tue 8:30 PM" or "Ended" for a scheduled debate. */
function useStageLabel() {
  const { t, i18n } = useTranslation();
  return (match: DebateMatch, board: DebateBoard) => {
    const stage = match.space_id ? board.stages[match.space_id] : undefined;
    if (stage?.status === 'live') return { state: 'live' as const, text: t('debates.liveNow', { defaultValue: 'Live now' }) };
    if (!stage || stage.status === 'ended') return { state: 'ended' as const, text: t('debates.ended', { defaultValue: 'Ended' }) };
    const at = new Date(stage.scheduled_at || match.starts_at || Date.now());
    const when = at.toLocaleString(i18n.language, { weekday: 'short', hour: 'numeric', minute: '2-digit' });
    return { state: 'upcoming' as const, text: t('debates.startsAt', { defaultValue: 'Starts {{when}}', when }) };
  };
}

// ------------------------------------------------------------ start a debate

function CreateDialog({ open, onOpenChange, me, onCreated }: {
  open: boolean; onOpenChange: (v: boolean) => void; me: Me | null; onCreated: (id: string) => void;
}) {
  const { t } = useTranslation();
  const [title, setTitle] = useState('');
  const [sideA, setSideA] = useState('');
  const [sideB, setSideB] = useState('');
  const [mySide, setMySide] = useState<VolunteerSide | null>('a');
  const [moderator, setModerator] = useState(false);
  const [timeLimit, setTimeLimit] = useState<number | null>(null);
  const [votes, setVotes] = useState(true);
  const [busy, setBusy] = useState(false);
  const ready = title.trim().length >= 4 && sideA.trim() && sideB.trim();

  const submit = async () => {
    if (!me || !ready) return;
    setBusy(true);
    try {
      const id = await createDebate(me, {
        title: title.trim(), sideA: sideA.trim(), sideB: sideB.trim(), moderator, timeLimit, votes,
        mySide: mySide === 'mod' && !moderator ? null : mySide,
      });
      setTitle(''); setSideA(''); setSideB('');
      onCreated(id);
    } catch (e) {
      toast.error(errorText(e));
    } finally {
      setBusy(false);
    }
  };

  const sideChoices: { id: VolunteerSide | null; label: string }[] = [
    { id: 'a', label: sideA.trim() || t('debates.sideA', { defaultValue: 'Side A' }) },
    { id: 'b', label: sideB.trim() || t('debates.sideB', { defaultValue: 'Side B' }) },
    ...(moderator ? [{ id: 'mod' as const, label: t('debates.moderate', { defaultValue: 'Moderate' }) }] : []),
    { id: null, label: t('debates.justWatch', { defaultValue: 'Not yet' }) },
  ];

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>{t('debates.startTitle', { defaultValue: 'Start a debate' })}</DialogTitle>
          <DialogDescription>{t('debates.startBody', { defaultValue: 'Pick a topic and its two sides. People put their face on a side and challenge each other.' })}</DialogDescription>
        </DialogHeader>
        <div className="flex flex-col gap-3">
          <label className="flex flex-col gap-1.5 text-[13px] font-semibold">
            {t('debates.topic', { defaultValue: 'Topic' })}
            <input className={INPUT} value={title} maxLength={140} onChange={e => setTitle(e.target.value)}
              placeholder={t('debates.topicHint', { defaultValue: 'Is AI a bigger opportunity or threat?' })} />
          </label>
          <div className="grid grid-cols-2 gap-3">
            <label className="flex flex-col gap-1.5 text-[13px] font-semibold">
              {t('debates.sideA', { defaultValue: 'Side A' })}
              <input className={INPUT} value={sideA} maxLength={80} onChange={e => setSideA(e.target.value)}
                placeholder={t('debates.sideAHint', { defaultValue: 'Opportunity' })} />
            </label>
            <label className="flex flex-col gap-1.5 text-[13px] font-semibold">
              {t('debates.sideB', { defaultValue: 'Side B' })}
              <input className={INPUT} value={sideB} maxLength={80} onChange={e => setSideB(e.target.value)}
                placeholder={t('debates.sideBHint', { defaultValue: 'Threat' })} />
            </label>
          </div>
          <div className="flex flex-col gap-2 pt-1">
            <p className="text-[13px] font-semibold">{t('debates.options', { defaultValue: 'Options' })}</p>
            <label className="flex items-center justify-between gap-3 text-[14px]">
              <span>{t('debates.optModerator', { defaultValue: 'Moderator' })}<span className="block text-[12px] opacity-70">{t('debates.optModeratorHint', { defaultValue: 'Someone runs the debate and keeps time' })}</span></span>
              <Switch checked={moderator} onCheckedChange={setModerator} />
            </label>
            <label className="flex items-center justify-between gap-3 text-[14px]">
              <span>{t('debates.optVotes', { defaultValue: 'Audience votes' })}<span className="block text-[12px] opacity-70">{t('debates.optVotesHint', { defaultValue: 'Listeners vote on who won' })}</span></span>
              <Switch checked={votes} onCheckedChange={setVotes} />
            </label>
            <div className="flex flex-col gap-1.5">
              <span className="text-[14px]">{t('debates.optTime', { defaultValue: 'Time limit' })}</span>
              <div className="flex flex-wrap gap-2">
                <button type="button" data-kit-chip data-size="sm" data-active={timeLimit === null} onClick={() => setTimeLimit(null)}>
                  {t('debates.noLimit', { defaultValue: 'None' })}
                </button>
                {TIME_LIMITS.map(m => (
                  <button key={m} type="button" data-kit-chip data-size="sm" data-active={timeLimit === m} onClick={() => setTimeLimit(m)}>
                    {t('debates.minutes', { defaultValue: '{{n}} min', n: m })}
                  </button>
                ))}
              </div>
            </div>
          </div>
          <div className="flex flex-col gap-1.5">
            <span className="text-[13px] font-semibold">{t('debates.yourSide', { defaultValue: 'Your side' })}</span>
            <div className="flex flex-wrap gap-2">
              {sideChoices.map(c => (
                <button key={String(c.id)} type="button" data-kit-chip data-size="sm" data-active={mySide === c.id}
                  className="max-w-full truncate" onClick={() => setMySide(c.id)}>{c.label}</button>
              ))}
            </div>
          </div>
          <KitButton className="mt-1 w-full" disabled={!ready || busy} onClick={() => void submit()}>
            {t('debates.post', { defaultValue: 'Post debate' })}
          </KitButton>
        </div>
      </DialogContent>
    </Dialog>
  );
}

// --------------------------------------------------------- answer a challenge

function PickTimeDialog({ match, onClose, onPick }: { match: DebateMatch | null; onClose: () => void; onPick: (at: Date) => void }) {
  const { t } = useTranslation();
  const [value, setValue] = useState('');
  const at = value ? new Date(value) : null;
  const ok = !!at && !Number.isNaN(at.getTime()) && at.getTime() > Date.now();
  return (
    <Dialog open={!!match} onOpenChange={v => !v && onClose()}>
      <DialogContent className="max-w-sm">
        <DialogHeader>
          <DialogTitle>{t('debates.pickTime', { defaultValue: 'Pick a time' })}</DialogTitle>
          <DialogDescription>{t('debates.pickTimeBody', { defaultValue: 'We set up a Stage for that time and remind you both.' })}</DialogDescription>
        </DialogHeader>
        <input type="datetime-local" className={INPUT} value={value} onChange={e => setValue(e.target.value)} />
        <KitButton className="w-full" disabled={!ok} onClick={() => at && onPick(at)}>
          {t('debates.schedule', { defaultValue: 'Schedule debate' })}
        </KitButton>
      </DialogContent>
    </Dialog>
  );
}

// ------------------------------------------------------------- one debate card

function DebateCard({ debate, board, me, onAction, onChallenge, single }: {
  debate: Debate;
  board: DebateBoard;
  me: Me | null;
  onAction: (fn: (me: Me) => Promise<unknown>, done?: string) => void;
  onChallenge: (debate: Debate, person: DebateVolunteer) => void;
  single: boolean;
}) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const stageLabel = useStageLabel();
  const vols = board.volunteers.filter(v => v.debate_id === debate.id);
  const mine = me ? vols.find(v => v.wallet === me.wallet) : undefined;
  const live = board.matches.filter(m => m.debate_id === debate.id && m.status === 'accepted');
  const shown = single ? live : live.slice(0, 3);
  const sideName = (s: DebateSide) => (s === 'a' ? debate.side_a : debate.side_b);
  const options = [
    debate.moderator ? t('debates.optModerator', { defaultValue: 'Moderator' }) : null,
    debate.time_limit_minutes ? t('debates.minutes', { defaultValue: '{{n}} min', n: debate.time_limit_minutes }) : null,
    debate.audience_votes ? t('debates.optVotes', { defaultValue: 'Audience votes' }) : null,
  ].filter(Boolean) as string[];

  const Side = ({ side }: { side: DebateSide }) => {
    const people = vols.filter(v => v.side === side);
    const onThis = mine?.side === side;
    return (
      <div className="flex min-w-0 flex-col gap-2 rounded-[10px] p-3" style={{ boxShadow: 'inset 0 0 0 1px var(--kit-hairline, rgb(255 255 255 / 0.1))' }} data-debate-side={side}>
        <p className="line-clamp-2 text-[14px] font-semibold leading-snug">{sideName(side)}</p>
        <p className="text-[12px] opacity-75">{t('debates.ready', { defaultValue: '{{n}} ready', n: formatCount(people.length) })}</p>
        <div className="flex min-h-9 flex-wrap gap-1.5">
          {people.slice(0, 10).map(p => {
            const canChallenge = !me || p.wallet !== me.wallet;
            return (
              <button key={p.wallet} type="button" title={canChallenge ? t('debates.challengeWho', { defaultValue: 'Challenge {{name}}', name: nameOf(p) }) : nameOf(p)}
                aria-label={canChallenge ? t('debates.challengeWho', { defaultValue: 'Challenge {{name}}', name: nameOf(p) }) : nameOf(p)}
                className="rounded-[8px] transition-transform active:scale-95" onClick={() => canChallenge && onChallenge(debate, p)}>
                <Face person={p} />
              </button>
            );
          })}
          {people.length > 10 ? <span className="flex h-9 items-center px-1 text-[12px] opacity-75">+{formatCount(people.length - 10)}</span> : null}
        </div>
        {onThis ? (
          <button type="button" data-kit-chip data-size="sm" data-active="true" className="self-start" onClick={() => onAction(m => setDebateSide(m, debate.id, null))}>
            {t('debates.leaveSide', { defaultValue: 'On this side · Leave' })}
          </button>
        ) : (
          <button type="button" data-kit-chip data-size="sm" className="self-start" onClick={() => onAction(m => setDebateSide(m, debate.id, side), t('debates.joined', { defaultValue: 'You are on this side. Tap someone on the other side to challenge them.' }))}>
            {t('debates.argueThis', { defaultValue: "I'll argue this" })}
          </button>
        )}
      </div>
    );
  };

  const mods = vols.filter(v => v.side === 'mod');
  return (
    <PageSection>
      <div className="flex flex-col gap-3" data-debate-id={debate.id}>
        <div className="min-w-0">
          <h2 className="text-[16px] font-semibold leading-snug">{debate.title}</h2>
          <p className="mt-1 text-[12px] opacity-75">
            {[debate.creator_username ? t('debates.by', { defaultValue: 'by @{{name}}', name: debate.creator_username }) : null, ...options].filter(Boolean).join(' · ')}
          </p>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <Side side="a" />
          <Side side="b" />
        </div>
        {debate.moderator ? (
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[13px] font-semibold">{t('debates.moderators', { defaultValue: 'Moderators' })}</span>
            {mods.slice(0, 8).map(p => <Face key={p.wallet} person={p} size="h-7 w-7" />)}
            {mine?.side === 'mod' ? (
              <button type="button" data-kit-chip data-size="sm" data-active="true" onClick={() => onAction(m => setDebateSide(m, debate.id, null))}>
                {t('debates.leaveModerate', { defaultValue: 'Moderating · Leave' })}
              </button>
            ) : (
              <button type="button" data-kit-chip data-size="sm" onClick={() => onAction(m => setDebateSide(m, debate.id, 'mod'))}>
                {t('debates.moderateThis', { defaultValue: "I'll moderate" })}
              </button>
            )}
          </div>
        ) : null}
        {shown.map(match => {
          const label = stageLabel(match, board);
          const a: Person = { wallet: match.a_wallet, username: match.a_username, avatar: match.a_avatar };
          const b: Person = { wallet: match.b_wallet, username: match.b_username, avatar: match.b_avatar };
          const votes = board.votes.filter(v => v.match_id === match.id);
          const myVote = me ? votes.find(v => v.wallet === me.wallet)?.side : undefined;
          const onStage = !!me && [match.a_wallet, match.b_wallet, match.mod_wallet].includes(me.wallet);
          return (
            <div key={match.id} className="flex flex-col gap-2 border-t pt-3" style={{ borderColor: 'var(--kit-hairline, rgb(255 255 255 / 0.1))' }} data-debate-match={match.id}>
              <div className="flex items-center gap-2">
                <Face person={a} size="h-7 w-7" />
                <span className="min-w-0 truncate text-[13px] font-semibold">{nameOf(a)}</span>
                <span className="shrink-0 text-[12px] opacity-70">{t('debates.vs', { defaultValue: 'vs' })}</span>
                <span className="min-w-0 truncate text-[13px] font-semibold">{nameOf(b)}</span>
                <Face person={b} size="h-7 w-7" />
                <span className="ml-auto shrink-0 text-[12px] font-semibold" data-live={label.state === 'live' || undefined}>{label.text}</span>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {match.space_id && label.state !== 'ended' ? (
                  <button type="button" data-kit-chip data-size="sm" data-active={label.state === 'live'} onClick={() => navigate(`/stage/${match.space_id}`)}>
                    {label.state === 'live' ? t('debates.listen', { defaultValue: 'Listen' }) : t('debates.open', { defaultValue: 'Open Stage' })}
                  </button>
                ) : null}
                {debate.audience_votes && !onStage ? (['a', 'b'] as DebateSide[]).map(s => {
                  const count = votes.filter(v => v.side === s).length;
                  return (
                    <button key={s} type="button" data-kit-chip data-size="sm" data-active={myVote === s} className="max-w-[46%]"
                      aria-label={t('debates.voteFor', { defaultValue: 'Vote {{side}}', side: sideName(s) })}
                      onClick={() => onAction(m => voteDebate(m, match.id, s))}>
                      <span className="truncate">{s === 'a' ? nameOf(a) : nameOf(b)}</span>
                      <span data-kit-chip-count>{formatCount(count)}</span>
                    </button>
                  );
                }) : debate.audience_votes ? (
                  <span className="text-[12px] opacity-75">
                    {t('debates.tally', { defaultValue: 'Votes {{a}} · {{b}}', a: formatCount(votes.filter(v => v.side === 'a').length), b: formatCount(votes.filter(v => v.side === 'b').length) })}
                  </span>
                ) : null}
              </div>
            </div>
          );
        })}
        <div className="flex flex-wrap gap-2">
          <button type="button" data-kit-chip data-size="sm"
            onClick={() => share(`${PAGE_URL}?debate=${debate.id}`, debate.title, t('debates.linkCopied', { defaultValue: 'Link copied' }))}>
            {t('debates.share', { defaultValue: 'Share' })}
          </button>
          {!single && live.length > shown.length ? (
            <button type="button" data-kit-chip data-size="sm" onClick={() => navigate(`/debates?debate=${debate.id}`)}>
              {t('debates.seeAll', { defaultValue: 'See all' })}
            </button>
          ) : null}
          {me && me.wallet === debate.creator_wallet ? (
            <button type="button" data-kit-chip data-size="sm" onClick={() => onAction(m => removeDebate(m, debate.id), t('debates.removed', { defaultValue: 'Debate removed' }))}>
              {t('debates.remove', { defaultValue: 'Remove' })}
            </button>
          ) : null}
        </div>
      </div>
    </PageSection>
  );
}

// ------------------------------------------------------------------ the page

export default function DebatesPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [params, setParams] = useSearchParams();
  const single = params.get('debate');
  const { walletAddress, isAuthenticated, user, openLoginModal } = useAuth();
  const me: Me | null = useMemo(() => (walletAddress && isAuthenticated
    ? { wallet: walletAddress.toLowerCase(), username: user?.username || null, avatar: persistableAvatar(user?.avatarImageUrl) }
    : null), [walletAddress, isAuthenticated, user?.username, user?.avatarImageUrl]);
  const [creating, setCreating] = useState(false);
  const [challenge, setChallenge] = useState<{ debate: Debate; person: DebateVolunteer } | null>(null);
  const [timing, setTiming] = useState<DebateMatch | null>(null);
  const [busy, setBusy] = useState(false);

  const query = useQuery({
    queryKey: ['debates', single ?? 'all'],
    queryFn: () => loadDebateBoard(single),
    refetchInterval: 20_000,
  });
  const board = query.data;
  const refresh = () => queryClient.invalidateQueries({ queryKey: ['debates'] });

  const signIn = (then?: () => void) => openLoginModal(then ? { then } : undefined);
  const run = (fn: (m: Me) => Promise<unknown>, done?: string) => {
    if (!me) { signIn(); return; }
    setBusy(true);
    void fn(me)
      .then(() => { if (done) toast.success(done); return refresh(); })
      .catch(e => toast.error(errorText(e)))
      .finally(() => setBusy(false));
  };

  const debatesById = useMemo(() => new Map((board?.debates ?? []).map(d => [d.id, d])), [board]);
  const waitingOnMe = (board?.matches ?? []).filter(m => me && m.status === 'pending' && m.challenger_wallet !== me.wallet && [m.a_wallet, m.b_wallet].includes(me.wallet));
  const sentByMe = (board?.matches ?? []).filter(m => me && m.status === 'pending' && m.challenger_wallet === me.wallet);

  const accept = (match: DebateMatch, at: Date | null) => {
    if (!me) return;
    setBusy(true);
    answerChallenge(me, match.id, true, at)
      .then(spaceId => {
        setTiming(null);
        void refresh();
        if (spaceId) {
          toast.success(at
            ? t('debates.scheduled', { defaultValue: 'Debate scheduled. You both get a reminder.' })
            : t('debates.startNow', { defaultValue: 'Stage ready. Tap Start to go live.' }));
          if (!at) navigate(`/stage/${spaceId}`);
        }
      })
      .catch(e => toast.error(errorText(e)))
      .finally(() => setBusy(false));
  };

  const otherSideOf = (debate: Debate, person: DebateVolunteer) => (person.side === 'a' ? debate.side_b : debate.side_a);

  return (
    <div className="min-h-screen">
      <SEOHead
        title={t('debates.metaTitle', { defaultValue: 'Debates: find someone to argue the other side | Riftn' })}
        description={t('debates.metaDescription', { defaultValue: 'Pick a topic, take a side and challenge someone on the other side to a live debate on a Riftn Stage. Optional moderator, time limit and audience votes.' })}
        url={single ? `${PAGE_URL}?debate=${single}` : PAGE_URL}
        image={OG_IMAGE}
      />
      <PageIsland
        className="max-w-2xl mx-auto"
        back
        backFallback="/stages"
        icon={<ThemedIcon icon="debates" alt="" className="h-[18px] w-[18px] object-contain" />}
        title={t('debates.title', { defaultValue: 'Debates' })}
      />
      <PageBody measure className="mx-auto">
        {single ? (
          <PageSection>
            <button type="button" data-kit-chip data-size="sm" onClick={() => setParams({})}>
              {t('debates.allDebates', { defaultValue: 'All debates' })}
            </button>
          </PageSection>
        ) : (
          <PageSection>
            <p className="mb-3 text-[14px] leading-snug opacity-80">
              {t('debates.intro', { defaultValue: 'Take a side on a topic, or tap someone on the other side to challenge them. When they accept, you both go on a Stage.' })}
            </p>
            <KitButton onClick={() => (me ? setCreating(true) : signIn(() => setCreating(true)))}>
              {t('debates.startTitle', { defaultValue: 'Start a debate' })}
            </KitButton>
          </PageSection>
        )}

        {waitingOnMe.length > 0 ? (
          <PageSection title={t('debates.waitingOnYou', { defaultValue: 'Challenges for you' })}>
            <div className="flex flex-col gap-3">
              {waitingOnMe.map(m => {
                const d = debatesById.get(m.debate_id);
                const challenger: Person = m.challenger_wallet === m.a_wallet
                  ? { wallet: m.a_wallet, username: m.a_username, avatar: m.a_avatar }
                  : { wallet: m.b_wallet, username: m.b_username, avatar: m.b_avatar };
                return (
                  <div key={m.id} className="flex flex-col gap-2" data-debate-challenge={m.id}>
                    <div className="flex items-center gap-2">
                      <Face person={challenger} />
                      <p className="min-w-0 text-[13px] leading-snug">
                        {t('debates.challengedYou', { defaultValue: '{{name}} challenged you on “{{title}}”', name: nameOf(challenger), title: d?.title ?? '' })}
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <KitButton disabled={busy} onClick={() => accept(m, null)}>{t('debates.acceptNow', { defaultValue: 'Debate now' })}</KitButton>
                      <KitButton variant="quiet" disabled={busy} onClick={() => setTiming(m)}>{t('debates.pickTime', { defaultValue: 'Pick a time' })}</KitButton>
                      <KitButton variant="quiet" disabled={busy} onClick={() => run(me2 => answerChallenge(me2, m.id, false, null))}>{t('debates.decline', { defaultValue: 'Decline' })}</KitButton>
                    </div>
                  </div>
                );
              })}
            </div>
          </PageSection>
        ) : null}

        {sentByMe.length > 0 ? (
          <PageSection title={t('debates.sent', { defaultValue: 'Your challenges' })}>
            <div className="flex flex-col gap-2">
              {sentByMe.map(m => {
                const d = debatesById.get(m.debate_id);
                const other: Person = m.challenger_wallet === m.a_wallet
                  ? { wallet: m.b_wallet, username: m.b_username, avatar: m.b_avatar }
                  : { wallet: m.a_wallet, username: m.a_username, avatar: m.a_avatar };
                return (
                  <div key={m.id} className="flex items-center gap-2">
                    <Face person={other} size="h-8 w-8" />
                    <p className="min-w-0 flex-1 truncate text-[13px]">
                      {t('debates.waitingFor', { defaultValue: 'Waiting for {{name}} · {{title}}', name: nameOf(other), title: d?.title ?? '' })}
                    </p>
                    <button type="button" data-kit-chip data-size="sm" disabled={busy} onClick={() => run(me2 => cancelChallenge(me2, m.id))}>
                      {t('debates.takeBack', { defaultValue: 'Take back' })}
                    </button>
                  </div>
                );
              })}
            </div>
          </PageSection>
        ) : null}

        {query.isLoading ? (
          <PageSection><div className="h-48 animate-pulse rounded-[10px] bg-white/5" /></PageSection>
        ) : !board?.debates.length ? (
          <PageEmpty
            icon="debates"
            title={single ? t('debates.gone', { defaultValue: 'This debate is gone' }) : t('debates.none', { defaultValue: 'No debates yet' })}
            body={t('debates.noneBody', { defaultValue: 'Start one: pick a topic and its two sides.' })}
            action={<KitButton onClick={() => (me ? setCreating(true) : signIn(() => setCreating(true)))}>{t('debates.startTitle', { defaultValue: 'Start a debate' })}</KitButton>}
          />
        ) : (
          board.debates.map(d => (
            <DebateCard key={d.id} debate={d} board={board} me={me} single={!!single}
              onAction={run} onChallenge={(debate, person) => (me ? setChallenge({ debate, person }) : signIn())} />
          ))
        )}
      </PageBody>

      <CreateDialog open={creating} onOpenChange={setCreating} me={me}
        onCreated={id => { setCreating(false); void refresh(); toast.success(t('debates.posted', { defaultValue: 'Debate posted' })); setParams({ debate: id }); }} />

      <Dialog open={!!challenge} onOpenChange={v => !v && setChallenge(null)}>
        <DialogContent className="max-w-sm">
          {challenge ? (
            <>
              <DialogHeader>
                <DialogTitle>{t('debates.challengeWho', { defaultValue: 'Challenge {{name}}', name: nameOf(challenge.person) })}</DialogTitle>
                <DialogDescription>
                  {t('debates.challengeBody', { defaultValue: 'They argue “{{theirs}}”. You argue “{{yours}}”. If they accept, you both go on a Stage.', theirs: challenge.person.side === 'a' ? challenge.debate.side_a : challenge.debate.side_b, yours: otherSideOf(challenge.debate, challenge.person) })}
                </DialogDescription>
              </DialogHeader>
              <KitButton className="w-full" disabled={busy} onClick={() => {
                const c = challenge;
                setChallenge(null);
                run(m => challengeDebater(m, c.debate.id, c.person.wallet), t('debates.challengeSent', { defaultValue: 'Challenge sent' }));
              }}>
                {t('debates.sendChallenge', { defaultValue: 'Send challenge' })}
              </KitButton>
            </>
          ) : null}
        </DialogContent>
      </Dialog>

      <PickTimeDialog match={timing} onClose={() => setTiming(null)} onPick={at => timing && accept(timing, at)} />
    </div>
  );
}
