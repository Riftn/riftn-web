/**
 * The screen before the arcade shooter starts: play online, play a friend, or
 * play alone. Drawn on the game page's own black stage, in the same plain
 * panels as the run result there, because the app's chrome and themes stop at
 * the door of a full-screen game.
 */
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Check, Copy, Loader2, Share2, Swords, User, Users } from 'lucide-react';
import { formatCount } from '@/lib/format-count';
import {
  arenaInviteLink,
  cleanRoomCode,
  fetchArenaBoard,
  type ArenaBoard,
  type ArenaChoice,
  type ArenaRoomInfo,
  type ArenaStatus,
} from '@/lib/arena/arena-session';

interface Props {
  slug: string;
  title: string;
  art: string;
  /** Two players on the same side (Street Slayer) rather than free for all. */
  coop?: boolean;
  signedIn: boolean;
  /** A room code from an invite link. */
  invitedTo: string | null;
  choice: ArenaChoice | null;
  status: ArenaStatus;
  error: string;
  room: ArenaRoomInfo | null;
  onChoose: (choice: ArenaChoice | null) => void;
  onSolo: () => void;
  onEnter: () => void;
  onSignIn: () => void;
}

const PRIMARY =
  'flex h-[42px] w-full items-center justify-center gap-2 rounded-[10px] bg-white px-4 text-sm font-semibold text-black transition-transform active:scale-[0.97] disabled:opacity-45';
const QUIET =
  'flex h-[42px] w-full items-center justify-center gap-2 rounded-[10px] bg-white/[0.06] px-4 text-sm font-semibold text-white ring-1 ring-inset ring-white/10 transition-transform active:scale-[0.97] disabled:opacity-45';

export function ArenaLobby({
  slug, title, art, coop = false, signedIn, invitedTo, choice, status, error, room, onChoose, onSolo, onEnter, onSignIn,
}: Props) {
  const { t } = useTranslation();
  const [board, setBoard] = useState<ArenaBoard | null>(null);
  const [friend, setFriend] = useState(Boolean(invitedTo));
  const [code, setCode] = useState(invitedTo ?? '');
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    const stop = new AbortController();
    // Co-op has no kills to rank; its board is the run board on the game page.
    if (!coop) fetchArenaBoard(stop.signal).then(setBoard).catch(() => undefined);
    return () => stop.abort();
  }, [coop]);

  useEffect(() => {
    if (!copied) return;
    const timer = window.setTimeout(() => setCopied(false), 1800);
    return () => window.clearTimeout(timer);
  }, [copied]);

  const busy = status === 'connecting';
  const hosting = choice?.mode === 'private' && room?.private && !invitedTo;
  const link = room ? arenaInviteLink(slug, room.code) : '';
  const typed = cleanRoomCode(code);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
    } catch {
      /* the link is on screen to copy by hand */
    }
  };
  const share = async () => {
    try {
      const text = coop
        ? t('arena.coopInviteText', { defaultValue: 'Fight next to me in {{title}} on Riftn', title })
        : t('arena.inviteText', { defaultValue: 'Play me at {{title}} on Riftn', title });
      await navigator.share({ title, text, url: link });
    } catch {
      /* closed the share sheet */
    }
  };

  const problem =
    error === 'full' ? t('arena.errorFull', { defaultValue: 'That room is full. Try a quick match.' })
      : error === 'signin' ? t('arena.errorSignIn', { defaultValue: 'Sign in to play online.' })
        : error ? t('arena.errorFailed', { defaultValue: 'Could not reach the match server. Try again.' })
          : '';

  return (
    <div className="absolute inset-0 z-10 overflow-y-auto bg-black">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-[46vh] bg-cover bg-center opacity-50"
        style={{ backgroundImage: `linear-gradient(to bottom, rgba(0,0,0,.25), #000), url(${art})` }}
      />
      <div className="relative mx-auto flex min-h-full w-full max-w-[920px] flex-col gap-3 px-3 pb-6 pt-[max(18vh,96px)]">
        <div className="px-1">
          <p className="text-[11px] font-semibold uppercase tracking-[0.25em] text-amber-400">
            {coop
              ? t('arena.coopKicker', { defaultValue: 'Co-op · 2 players' })
              : t('arena.kicker', { defaultValue: 'Free for all · up to 8 players' })}
          </p>
          <h1 className="mt-1 text-3xl font-bold leading-tight text-white">{title}</h1>
          <p className="mt-1 text-[13px] leading-snug text-zinc-300">
            {coop
              ? t('arena.coopPitch', { defaultValue: 'Team up with a partner and clear the street together.' })
              : board && board.online.players > 0
              ? t('arena.onlineNow', { defaultValue: '{{shown}} playing now', count: board.online.players, shown: formatCount(board.online.players) })
              : t('arena.beFirst', { defaultValue: 'First to 30 wins. Be the first one in.' })}
          </p>
        </div>

        <div className="grid gap-3 md:grid-cols-[1.15fr_1fr]">
          <div className="flex flex-col gap-3 rounded-2xl bg-zinc-950 p-3 ring-1 ring-white/10">
            {hosting && room ? (
              <>
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-[0.25em] text-zinc-500">
                    {t('arena.yourRoom', { defaultValue: 'Your private room' })}
                  </p>
                  <p className="mt-1 font-mono text-2xl font-bold tracking-[0.2em] text-white">{room.code}</p>
                  <p className="mt-1 text-[13px] leading-snug text-zinc-400">
                    {coop
                      ? t('arena.coopInviteHint', { defaultValue: 'Send this link. Whoever opens it fights by your side.' })
                      : t('arena.inviteHint', { defaultValue: 'Send this link. Anyone who opens it joins your match.' })}
                  </p>
                </div>
                <p className="truncate rounded-[10px] bg-white/[0.06] px-3 py-2.5 text-[13px] text-zinc-200 ring-1 ring-inset ring-white/10">
                  {link.replace('https://', '')}
                </p>
                <div className="grid grid-cols-2 gap-2">
                  <button type="button" className={QUIET} onClick={copy}>
                    {copied ? <Check className="h-4 w-4 shrink-0" /> : <Copy className="h-4 w-4 shrink-0" />}
                    {copied ? t('arena.copied', { defaultValue: 'Copied' }) : t('arena.copyLink', { defaultValue: 'Copy link' })}
                  </button>
                  {typeof navigator !== 'undefined' && 'share' in navigator ? (
                    <button type="button" className={QUIET} onClick={share}>
                      <Share2 className="h-4 w-4 shrink-0" />
                      {t('arena.share', { defaultValue: 'Share' })}
                    </button>
                  ) : (
                    <button type="button" className={QUIET} onClick={() => onChoose(null)}>
                      {t('arena.back', { defaultValue: 'Back' })}
                    </button>
                  )}
                </div>
                <button type="button" className={PRIMARY} onClick={onEnter}>
                  <Swords className="h-4 w-4 shrink-0" />
                  {coop ? t('arena.coopEnter', { defaultValue: 'Start the fight' }) : t('arena.enter', { defaultValue: 'Enter the match' })}
                </button>
              </>
            ) : !signedIn ? (
              <>
                <p className="text-[13px] leading-snug text-zinc-300">
                  {invitedTo
                    ? t('arena.signInInvite', { defaultValue: 'You were invited to room {{code}}. Sign in to join.', code: invitedTo })
                    : coop
                      ? t('arena.coopSignInPitch', { defaultValue: 'Sign in to fight next to another player online.' })
                      : t('arena.signInPitch', { defaultValue: 'Sign in to play other people. Your name goes on the scoreboard.' })}
                </p>
                <button type="button" className={PRIMARY} onClick={onSignIn}>
                  {t('arena.signIn', { defaultValue: 'Sign in to play online' })}
                </button>
                <button type="button" className={QUIET} onClick={onSolo}>
                  <User className="h-4 w-4 shrink-0" />
                  {t('arena.solo', { defaultValue: 'Play solo' })}
                </button>
              </>
            ) : friend ? (
              <>
                <p className="text-[11px] font-semibold uppercase tracking-[0.25em] text-zinc-500">
                  {t('arena.friendTitle', { defaultValue: 'Play with a friend' })}
                </p>
                <button type="button" className={PRIMARY} disabled={busy} onClick={() => onChoose({ mode: 'private' })}>
                  {busy && !typed ? <Loader2 className="h-4 w-4 shrink-0 animate-spin" /> : <Users className="h-4 w-4 shrink-0" />}
                  {t('arena.createRoom', { defaultValue: 'Create a private room' })}
                </button>
                <div className="flex gap-2">
                  <input
                    value={code}
                    onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8))}
                    placeholder={t('arena.codePlaceholder', { defaultValue: 'Room code' })}
                    aria-label={t('arena.codePlaceholder', { defaultValue: 'Room code' })}
                    autoCapitalize="characters"
                    autoComplete="off"
                    spellCheck={false}
                    className="h-[42px] min-w-0 flex-1 rounded-[10px] bg-white/[0.06] px-3 font-mono text-base tracking-[0.15em] text-white outline-none ring-1 ring-inset ring-white/10 placeholder:font-sans placeholder:tracking-normal placeholder:text-zinc-500 focus-visible:ring-white/40"
                  />
                  <button
                    type="button"
                    className={`${QUIET} !w-auto shrink-0`}
                    disabled={!typed || busy}
                    onClick={() => typed && onChoose({ mode: 'private', code: typed })}
                  >
                    {busy && typed ? <Loader2 className="h-4 w-4 shrink-0 animate-spin" /> : null}
                    {t('arena.join', { defaultValue: 'Join' })}
                  </button>
                </div>
                <button type="button" className="self-start text-[13px] text-zinc-400 underline-offset-2 [@media(hover:hover)]:hover:text-white [@media(hover:hover)]:hover:underline" onClick={() => { setFriend(false); onChoose(null); }}>
                  {t('arena.back', { defaultValue: 'Back' })}
                </button>
              </>
            ) : (
              <>
                <button type="button" className={PRIMARY} disabled={busy} onClick={() => onChoose({ mode: 'quick' })}>
                  {busy ? <Loader2 className="h-4 w-4 shrink-0 animate-spin" /> : <Swords className="h-4 w-4 shrink-0" />}
                  {coop
                    ? busy
                      ? t('arena.coopFinding', { defaultValue: 'Finding a partner' })
                      : t('arena.coopQuick', { defaultValue: 'Find a partner' })
                    : busy
                      ? t('arena.finding', { defaultValue: 'Finding a match' })
                      : t('arena.quick', { defaultValue: 'Quick match' })}
                </button>
                <button type="button" className={QUIET} disabled={busy} onClick={() => setFriend(true)}>
                  <Users className="h-4 w-4 shrink-0" />
                  {t('arena.friend', { defaultValue: 'Play with a friend' })}
                </button>
                <button type="button" className={QUIET} disabled={busy} onClick={onSolo}>
                  <User className="h-4 w-4 shrink-0" />
                  {t('arena.solo', { defaultValue: 'Play solo' })}
                </button>
              </>
            )}
            {problem ? <p role="alert" className="text-[13px] leading-snug text-amber-300">{problem}</p> : null}
            <p className="text-xs leading-snug text-zinc-500">
              {coop
                ? t('arena.coopNote', { defaultValue: 'Your partner can drop in at any point on the street.' })
                : t('arena.loadNote', { defaultValue: 'The level builds on your device first. That takes up to a minute.' })}
            </p>
          </div>

          {coop ? (
            <div className="rounded-2xl bg-zinc-950 p-3 ring-1 ring-white/10">
              <p className="text-[11px] font-semibold uppercase tracking-[0.25em] text-zinc-500">
                {t('arena.coopHowTitle', { defaultValue: 'How co-op works' })}
              </p>
              <ul className="mt-2 space-y-1.5">
                {[
                  t('arena.coopHow1', { defaultValue: 'Both of you pick a fighter and walk the same street.' }),
                  t('arena.coopHow2', { defaultValue: 'More baddies come at a pair, so watch each other’s backs.' }),
                  t('arena.coopHow3', { defaultValue: 'Knocked out? Stand next to your partner to pick them back up.' }),
                ].map((line) => (
                  <li key={line} className="rounded-lg bg-white/[0.04] px-2.5 py-2 text-[13px] leading-snug text-zinc-200">{line}</li>
                ))}
              </ul>
            </div>
          ) : (
          <div className="rounded-2xl bg-zinc-950 p-3 ring-1 ring-white/10">
            <p className="text-[11px] font-semibold uppercase tracking-[0.25em] text-zinc-500">
              {t('arena.topPlayers', { defaultValue: 'Top players' })}
            </p>
            {!board ? (
              <div className="mt-2 space-y-1.5" aria-hidden="true">
                {[0, 1, 2, 3, 4].map((i) => <div key={i} className="h-8 rounded-lg bg-white/[0.04]" />)}
              </div>
            ) : board.top.length === 0 ? (
              <p className="mt-2 text-[13px] leading-snug text-zinc-400">
                {t('arena.noScores', { defaultValue: 'No matches played yet. The first win takes the top spot.' })}
              </p>
            ) : (
              <ol className="mt-2 space-y-1.5">
                {board.top.slice(0, 5).map((row) => (
                  <li key={`${row.rank}-${row.name}`} className="flex h-8 items-center gap-2 rounded-lg bg-white/[0.04] px-2 text-[13px] text-zinc-200">
                    <span className="w-4 shrink-0 tabular-nums text-zinc-500">{row.rank}</span>
                    <span className="min-w-0 flex-1 truncate font-medium">{row.name}</span>
                    <span className="shrink-0 tabular-nums text-zinc-400">
                      {t('arena.kills', { defaultValue: '{{shown}} kills', count: row.kills, shown: formatCount(row.kills) })}
                    </span>
                  </li>
                ))}
              </ol>
            )}
            {board?.me && board.me.kills > 0 ? (
              <p className="mt-2 text-xs leading-snug text-zinc-400">
                {t('arena.yourLine', {
                  defaultValue: 'You: {{kills}} kills, {{wins}} wins',
                  kills: formatCount(board.me.kills),
                  wins: formatCount(board.me.wins),
                })}
                {board.me.rank ? ` · #${formatCount(board.me.rank)}` : ''}
              </p>
            ) : null}
          </div>
          )}
        </div>

        <Link to="/arcade" className="self-center px-3 py-2 text-[13px] text-zinc-400 underline-offset-2 [@media(hover:hover)]:hover:text-white [@media(hover:hover)]:hover:underline">
          {t('arena.backToArcade', { defaultValue: 'Back to the arcade' })}
        </Link>
      </div>
    </div>
  );
}
