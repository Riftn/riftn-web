/**
 * Debates board — /debates
 *
 * Each debate is a topic with two sides. People put their face on the side
 * they will argue (or offer to moderate, when the debate wants a moderator).
 * Tap someone on the other side to challenge them; when they accept, a Stage
 * is set up with both of you as speakers, now or at a time they pick. Each
 * debate picks its own options: a moderator, a time limit, audience votes.
 * `?debate=<id>` opens one debate on its own. The start form is on the page;
 * topic ideas fill it in, and until there is a debate it is open from the start.
 *
 * Rules live in supabase/migrations/20261130200000_debates_board.sql.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import { walledRow } from '@/components/ErrorBoundary';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { SEOHead } from '@/components/SEOHead';
import { KitButton, PageBody, PageEmpty, PageIsland, PageSection } from '@/components/app/page-kit/PageKit';
import { ThemedIcon } from '@/components/app/war/WarHudIcon';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { useAuth } from '@/contexts/AuthContext';
import { DebateFace, type DebatePerson as Person } from '@/components/app/debates/DebateFace';
import { DebateForm, useDebateDraft } from '@/components/app/debates/DebateForm';
import { DebateHowItWorks, DebateIdeas } from '@/components/app/debates/DebateIdeas';
import { formatCount } from '@/lib/format-count';
import {
  answerChallenge, cancelChallenge, challengeDebater, loadDebateBoard,
  persistableAvatar, removeDebate, setDebateSide, voteDebate,
  type Debate, type DebateBoard, type DebateMatch, type DebateSide, type DebateVolunteer, type Me,
} from '@/lib/debates';
import { personHandle, someone } from '@/lib/person-name';
import { ProfileFaceLink } from '@/components/app/ProfileFaceLink';
import { pollLoaded } from '@/lib/poll-loaded';

/** Two columns where the page is wide enough for them, one on phones. The form is the tall one, so it takes the second column. */
const WIDE_PAIR = 'grid grid-cols-1 items-start gap-3 xl:grid-cols-2 xl:grid-rows-[auto_1fr] xl:[&>[data-debate-form]]:col-start-2 xl:[&>[data-debate-form]]:row-span-2 xl:[&>[data-debate-form]]:row-start-1';

const PAGE_URL = 'https://riftn.com/debates';
const OG_IMAGE = 'https://riftn.com/og/debates.jpg';
const INPUT = 'h-11 w-full rounded-[10px] border border-white/10 bg-white/5 px-3 text-[16px] outline-none';

const nameOf = (p: Person) => personHandle(p, someone());
const errorText = (e: unknown) => (e instanceof Error ? e.message : String(e));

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

const DebateCard = walledRow(function DebateCard({ debate, board, me, onAction, onChallenge, single }: {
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
                <DebateFace person={p} />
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
            {mods.slice(0, 8).map(p => <ProfileFaceLink key={p.wallet} person={{ username: p.username, address: p.wallet }} name={nameOf(p)}><DebateFace person={p} size="h-7 w-7" /></ProfileFaceLink>)}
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
                <ProfileFaceLink person={{ username: a.username, address: a.wallet }} name={nameOf(a)}>
                  <DebateFace person={a} size="h-7 w-7" />
                </ProfileFaceLink>
                <span className="min-w-0 truncate text-[13px] font-semibold">{nameOf(a)}</span>
                <span className="shrink-0 text-[12px] opacity-70">{t('debates.vs', { defaultValue: 'vs' })}</span>
                <span className="min-w-0 truncate text-[13px] font-semibold">{nameOf(b)}</span>
                <ProfileFaceLink person={{ username: b.username, address: b.wallet }} name={nameOf(b)}>
                  <DebateFace person={b} size="h-7 w-7" />
                </ProfileFaceLink>
                <span className="ml-auto shrink-0 text-[12px] font-semibold" data-live={label.state === 'live' || undefined}>{label.text}</span>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {match.space_id && label.state !== 'ended' ? (
                  <button type="button" data-kit-chip data-size="sm" data-active={label.state === 'live'} onClick={() => navigate(`/stage/${match.space_id}`)}>
                    {label.state === 'live' ? t('debates.listen', { defaultValue: 'Listen' }) : t('debates.open', { defaultValue: 'Open stage' })}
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
}, (props) => props.debate, 'DebateCard');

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
  const { draft, change } = useDebateDraft();
  const formRef = useRef<HTMLDivElement>(null);
  // Counts asks to see the form, so tapping a second idea scrolls back to it too.
  const [showForm, setShowForm] = useState(0);
  useEffect(() => {
    const el = formRef.current;
    if (!showForm || !el) return;
    const { top } = el.getBoundingClientRect();
    if (top >= 0 && top < window.innerHeight / 3) return;
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    el.scrollIntoView({ block: 'start', behavior: still ? 'auto' : 'smooth' });
  }, [showForm]);
  const [challenge, setChallenge] = useState<{ debate: Debate; person: DebateVolunteer } | null>(null);
  const [timing, setTiming] = useState<DebateMatch | null>(null);
  const [busy, setBusy] = useState(false);

  const query = useQuery({
    queryKey: ['debates', single ?? 'all'],
    queryFn: () => loadDebateBoard(single),
    refetchInterval: pollLoaded(20_000),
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

  const empty = !single && !query.isLoading && !board?.debates.length;
  // Something typed keeps the form open even if a first debate arrives meanwhile.
  const formOpen = creating || !!(draft.title || draft.sideA || draft.sideB);
  const openForm = (topic?: { title: string; sideA: string; sideB: string }) => {
    if (topic) change(topic);
    setCreating(true);
    setShowForm(n => n + 1);
  };
  const form = (
    <div ref={formRef} data-debate-form data-kit-flat-skip className="scroll-mt-28">
      <PageSection
        title={t('debates.startTitle', { defaultValue: 'Start a debate' })}
        action={empty ? undefined : (
          <button type="button" data-kit-chip data-size="sm" onClick={() => { change({ title: '', sideA: '', sideB: '' }); setCreating(false); }}>
            {t('common.cancel', { defaultValue: 'Cancel' })}
          </button>
        )}
      >
        <DebateForm draft={draft} change={change} me={me} preview onSignIn={() => signIn()}
          onCreated={id => { setCreating(false); void refresh(); toast.success(t('debates.posted', { defaultValue: 'Debate posted' })); setParams({ debate: id }); }} />
      </PageSection>
    </div>
  );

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
        ) : !empty && !formOpen && !query.isLoading ? (
          <PageSection>
            <KitButton onClick={() => openForm()}>{t('debates.startTitle', { defaultValue: 'Start a debate' })}</KitButton>
          </PageSection>
        ) : null}

        {!single && !empty && formOpen ? form : null}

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
                      <ProfileFaceLink person={{ username: challenger.username, address: challenger.wallet }} name={nameOf(challenger)}>
                        <DebateFace person={challenger} />
                      </ProfileFaceLink>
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
                    <ProfileFaceLink person={{ username: other.username, address: other.wallet }} name={nameOf(other)}>
                      <DebateFace person={other} size="h-8 w-8" />
                    </ProfileFaceLink>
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
          Array.from({ length: single ? 1 : 3 }, (_, i) => (
            <PageSection key={i} aria-hidden>
              <div className="theme-skeleton h-4 w-3/5 rounded" />
              <div className="theme-skeleton mt-2 h-3 w-2/5 rounded" />
              <div className="mt-3 grid grid-cols-2 gap-3">
                <div className="theme-skeleton h-[142px] rounded-[10px]" />
                <div className="theme-skeleton h-[142px] rounded-[10px]" />
              </div>
            </PageSection>
          ))
        ) : single && !board?.debates.length ? (
          <PageEmpty
            icon="debates"
            title={t('debates.gone', { defaultValue: 'This debate is gone' })}
            body={t('debates.noneBody', { defaultValue: 'Start one: pick a topic and its two sides.' })}
            action={<KitButton onClick={() => { setParams({}); openForm(); }}>{t('debates.startTitle', { defaultValue: 'Start a debate' })}</KitButton>}
          />
        ) : (
          board?.debates.map(d => (
            <DebateCard key={d.id} debate={d} board={board} me={me} single={!!single}
              onAction={run} onChallenge={(debate, person) => (me ? setChallenge({ debate, person }) : signIn())} />
          ))
        )}

        {single || query.isLoading ? null : (
          <div className={WIDE_PAIR} data-kit-flat-skip>
            <DebateIdeas onPick={openForm} />
            {empty ? form : null}
            <DebateHowItWorks />
          </div>
        )}
      </PageBody>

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
