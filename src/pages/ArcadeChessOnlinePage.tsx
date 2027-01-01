import { translateCopy as _translateCopy } from '@/i18n/copy';
import { askSignIn } from '@/lib/ask-sign-in';
import { useTranslation as _useCopy } from 'react-i18next';
import { lockBodyScroll } from '@/lib/body-scroll-lock';
/**
 * Online King's Gambit
 * ====================
 * `/arcade/kings-gambit/online` — the lobby, and then the live board.
 *
 * THE SPLIT
 * ---------
 * The game frame stays exactly as sandboxed as it is for single player:
 * opaque origin, no `allow-same-origin`, no network of its own. Everything
 * that talks to a server happens on THIS side — matchmaking through the
 * chess-match edge function, the live feed of the opponent's moves over
 * Supabase Realtime — and crosses into the frame as postMessage. The board
 * never sees a token, a wallet or a socket, which is what makes it safe to
 * keep vendoring a third-party build under it.
 *
 * The frame protocol is documented in the game's own source
 * (web/src/core/hostBridge.ts in the fork this build is vendored from).
 * In short: the frame announces `bridge-ready`, this page answers `start`,
 * then `move` comes out after every local move and `opponent-move`,
 * `clock` and `result` go in. `desync` from the frame or a 409 from the
 * function both mean the boards disagree, and the cure is the same either
 * way: re-`start` the frame from the server's FEN. The server is always
 * right — it is the only party that validates anything.
 *
 * WHY MOVES RIDE chess_moves INSERTS AND NOT MATCH UPDATES
 * --------------------------------------------------------
 * Realtime UPDATE payloads carry the row, but a move is a delta: the frame
 * wants from/to/promotion, not a FEN to diff. The chess_moves row carries
 * exactly that, plus both clocks as the server settled them, so one INSERT
 * event is both the move and the clock sync. Match UPDATEs are still
 * watched — they are how a finish (resignation, timeout, checkmate) and
 * the join handshake arrive.
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ChevronRight, Crown, Loader2 } from "lucide-react";

import { toast } from 'sonner';
import { SEOHead } from '@/components/SEOHead';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { TooltipProvider } from '@/components/ui/tooltip';
import { NameBadge } from '@/components/app/NameBadge';
import { KitButton, PageBody, PageEmpty, PageIsland, PageRowsLoading, PageSection } from '@/components/app/page-kit/PageKit';
import { EndBoard } from '@/components/app/arcade/EndBoard';
import { ArcadeLeaderboard } from '@/components/app/arcade/ArcadeLeaderboard';
import { GameTokens } from '@/components/app/arcade/GameTokens';
import { GameVoiceBar } from '@/components/app/arcade/GameVoiceBar';
import { useBoardVoice } from '@/lib/game-voice/use-board-voice';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';
import { dehubAuthHeaders } from '@/lib/ai-invoke';
import { usePersonName } from '@/hooks/use-person-name';
import { profileAvatar, profileName, useWalletProfiles } from '@/hooks/use-wallet-profiles';
import type { DeHubUser } from '@/lib/api/dehub/types';
import { setBackgroundPaused, scheduleBackgroundResume } from '@/lib/background-gate';
import { ARCADE_SANDBOX } from '@/config/arcade-games';
import { LoadFailed } from '@/components/app/LoadFailed';

const CHESS_URL = (import.meta.env.VITE_CHESS_GAME_URL as string | undefined) || '/chess-game/crown.html';
/** `#online` holds the game's own menu back — the lobby out here is the menu. */
const FRAME_URL = `${CHESS_URL}#online`;

const GAME_SOURCE = 'chess-game';
const HOST_SOURCE = 'dehub-host';

const OPEN_QUERY_KEY = 'chess-open-challenges';
const MINE_QUERY_KEY = 'chess-my-match';

const CLOCK_CHOICES = [
  { get label() { return _translateCopy("copy.53bc57cdb692", { defaultValue: "5 min" }); }, ms: 5 * 60_000 },
  { get label() { return _translateCopy("copy.8361323b37e4", { defaultValue: "10 min" }); }, ms: 10 * 60_000 },
  { get label() { return _translateCopy("copy.8d616d350961", { defaultValue: "15 min" }); }, ms: 15 * 60_000 },
] as const;

interface ChessMatch {
  id: string;
  status: 'open' | 'active' | 'finished' | 'cancelled';
  created_by: string;
  opponent: string | null;
  white_wallet: string | null;
  black_wallet: string | null;
  stake_dhb: number;
  clock_initial_ms: number;
  start_fen: string | null;
  fen: string;
  turn: 'w' | 'b';
  ply: number;
  white_ms: number | null;
  black_ms: number | null;
  last_move_at: string | null;
  winner: 'w' | 'b' | null;
  end_reason: string | null;
  created_at: string;
}

interface ChessMoveRow {
  match_id: string;
  ply: number;
  wallet: string;
  from_sq: string;
  to_sq: string;
  promotion: string | null;
  white_ms: number | null;
  black_ms: number | null;
}

/** Remaining ms for the side to move, charged for the time since the last
 * move landed — the same arithmetic the edge function settles with. */
function liveClock(match: ChessMatch): { whiteMs: number; blackMs: number } {
  let whiteMs = match.white_ms ?? 0;
  let blackMs = match.black_ms ?? 0;
  if (match.status === 'active' && match.last_move_at) {
    const spent = Math.max(0, Date.now() - new Date(match.last_move_at).getTime());
    if (match.turn === 'w') whiteMs -= spent;
    else blackMs -= spent;
  }
  return { whiteMs: Math.max(0, whiteMs), blackMs: Math.max(0, blackMs) };
}

async function invokeChess(body: Record<string, unknown>): Promise<{ match?: ChessMatch; error?: string }> {
  const { data, error } = await supabase.functions.invoke('chess-match', {
    body,
    headers: dehubAuthHeaders(),
  });
  if (error) {
    // The function answers errors as JSON with a message worth showing;
    // supabase-js buries the body in the error context.
    try {
      const context = (error as { context?: Response }).context;
      if (context) {
        const parsed = await context.json();
        if (parsed?.error) return { error: String(parsed.error) };
      }
    } catch {
      // Fall through to the generic message.
    }
    return { error: error.message || _translateCopy("copy.f364d8da5b94", { defaultValue: "The match server did not answer." }) };
  }
  return data as { match?: ChessMatch; error?: string };
}

// ------------------------------------------------------------- who is who
//
// A lobby row is a person, not an address. Identity (name, avatar, badge
// balance) comes from api.dehub.io's public account_info endpoint through
// `useWalletProfiles`, which the leaderboards share — a player who appears on
// both the ladder and this lobby is fetched once.
//
// The RECORD comes from the chess_records view: our own finished matches
// aggregated in the database, derived rather than stored so it can never drift
// from the games it counts. It is the head-to-head line on a challenge, not a
// ranking — the ladder at the foot of the page is the ranking.

interface ChessRecord {
  wallet: string;
  played: number;
  wins: number;
  losses: number;
  draws: number;
}

function useChessRecords(wallets: string[]): Record<string, ChessRecord> {
  const { data } = useQuery({
    // Sorted so the same set of wallets in a different order is the same key.
    queryKey: ['chess-records', [...wallets].sort().join(',')],
    queryFn: async () => {
      const { data, error } = await supabase
        // eslint-disable-next-line @typescript-eslint/no-explicit-any -- view is newer than the generated types
        .from('chess_records' as any)
        .select('*')
        .in('wallet', wallets);
      if (error) throw error;
      return (data || []) as unknown as ChessRecord[];
    },
    enabled: wallets.length > 0,
    staleTime: 30_000,
  });
  const map: Record<string, ChessRecord> = {};
  for (const row of data ?? []) map[row.wallet] = row;
  return map;
}


function recordLine(record: ChessRecord | undefined): string {
  if (!record || record.played === 0) return _translateCopy("copy.fc09b7dd0411", { defaultValue: "First battle" });
  return _translateCopy("copy.7a73328114fe", { defaultValue: "{{value1}}W · {{value2}}L · {{value3}}D", value1: record.wins, value2: record.losses, value3: record.draws });
}

/** The other seat at a match, from one player's point of view. */
function otherPlayer(match: ChessMatch, me: string | null): string | null {
  if (!me) return null;
  return match.created_by === me ? match.opponent : match.created_by;
}

// ---------------------------------------------------------------- the lobby

function ChallengeRow({
  match,
  profile,
  record,
  mine,
  busy,
  onJoin,
  onCancel,
}: {
  match: ChessMatch;
  profile?: DeHubUser;
  record?: ChessRecord;
  mine: boolean;
  busy: boolean;
  onJoin: (match: ChessMatch) => void;
  onCancel: (match: ChessMatch) => void;
}) {
  const { t: _copy } = _useCopy();
  const { t } = useTranslation();
  const minutes = Math.round(match.clock_initial_ms / 60_000);
  const name = usePersonName(match.created_by, profile);
  const avatarUrl = profileAvatar(profile, match.created_by);
  return (
    <div className="flex items-center gap-3 py-3">
      <Avatar className="h-10 w-10 shrink-0">
        {avatarUrl ? <AvatarImage src={avatarUrl} alt="" /> : null}
        <AvatarFallback className="bg-zinc-800 text-sm font-medium text-white">
          {name.charAt(0).toUpperCase()}
        </AvatarFallback>
      </Avatar>
      <div className="min-w-0 flex-1">
        <p className="flex items-center gap-1.5 text-sm font-medium text-white">
          <span className="inline-flex items-baseline gap-1 min-w-0 truncate">
            {name}
            <NameBadge address={match.created_by} badgeBalance={profile?.badgeBalance} username={profile?.username} />
          </span>
          {mine ? <span className="shrink-0 text-xs font-normal text-zinc-400">{_copy("copy.d1eb47c77576", { defaultValue: "(you)" })}</span> : null}
        </p>
        <p className="text-xs text-zinc-400">
          {minutes}{_copy("copy.46e2a1c0fa99", { defaultValue: " min · " })}{match.start_fen ? _copy("copy.d8548d6fc0b9", { defaultValue: "King's Gambit opening" }) : _copy("copy.ef6691545d2c", { defaultValue: "Standard" })} · {recordLine(record)}
        </p>
      </div>
      {mine ? (
        <button type="button" data-kit-chip data-size="sm" className="shrink-0" disabled={busy} onClick={() => onCancel(match)}>
          {_copy("copy.164546a9c548", { defaultValue: "Withdraw" })}
        </button>
      ) : (
        <button type="button" data-kit-chip data-size="sm" className="shrink-0" disabled={busy} onClick={() => onJoin(match)}>
          {t('arcade.chessAccept')}
        </button>
      )}
    </div>
  );
}

// ----------------------------------------------------------------- the page

export default function ArcadeChessOnlinePage() {
  const { t: _copy } = _useCopy();
  const { t } = useTranslation();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { walletAddress } = useAuth();
  const wallet = walletAddress?.toLowerCase() ?? null;

  const [match, setMatch] = useState<ChessMatch | null>(null);
  const [busy, setBusy] = useState(false);
  const [clockMs, setClockMs] = useState<number>(CLOCK_CHOICES[1].ms);
  const [variant, setVariant] = useState<'standard' | 'kings-gambit'>('kings-gambit');

  const frameRef = useRef<HTMLIFrameElement | null>(null);
  const [frameEpoch, setFrameEpoch] = useState(0);
  /** Ply the frame was last `start`ed at, or null before the first start.
   * A re-start is only worth a board reset when the server has moved on. */
  const startedAtPly = useRef<number | null>(null);
  /** Last ply relayed into the frame, so a Realtime replay is not a repeat. */
  const relayedPly = useRef(-1);
  /** Throttles flag claims: one call per fallen flag, not one per tick. */
  const claimedAt = useRef(0);

  const inMatch = match !== null && match.status !== 'cancelled';
  useBoardVoice(match?.status === 'active' ? match.id : null);

  // ------------------------------------------------------------- lobby data
  const { data: openChallenges = [], isLoading: lobbyLoading, isLoadingError: lobbyFailed, refetch: refetchLobby } = useQuery({
    queryKey: [OPEN_QUERY_KEY],
    queryFn: async () => {
      const { data, error } = await supabase
        // eslint-disable-next-line @typescript-eslint/no-explicit-any -- table is newer than the generated types
        .from('chess_matches' as any)
        .select('*')
        .eq('status', 'open')
        .order('created_at', { ascending: false })
        .limit(50);
      if (error) throw error;
      return (data || []) as unknown as ChessMatch[];
    },
    enabled: !inMatch,
    staleTime: 10_000,
  });

  // A live match of mine, from a previous visit or another tab. One row is
  // enough — the function will not seat a wallet at two active boards that
  // matter; if several exist, the newest is the one to offer.
  const { data: myLiveMatch } = useQuery({
    queryKey: [MINE_QUERY_KEY, wallet],
    queryFn: async () => {
      if (!wallet) return null;
      const { data, error } = await supabase
        // eslint-disable-next-line @typescript-eslint/no-explicit-any -- table is newer than the generated types
        .from('chess_matches' as any)
        .select('*')
        .in('status', ['open', 'active'])
        .or(`created_by.eq.${wallet},opponent.eq.${wallet}`)
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle();
      if (error) throw error;
      return (data as unknown as ChessMatch) ?? null;
    },
    enabled: !!wallet && !inMatch,
    staleTime: 10_000,
  });

  // Every wallet the page is currently showing a human for. The set feeds
  // both enrichment passes; the active match's seats are included so the
  // frame can be handed a real opponent name.
  const lobbyWallets = useMemo(() => {
    const set = new Set<string>();
    for (const challenge of openChallenges) set.add(challenge.created_by);
    if (myLiveMatch) {
      set.add(myLiveMatch.created_by);
      if (myLiveMatch.opponent) set.add(myLiveMatch.opponent);
    }
    if (match) {
      set.add(match.created_by);
      if (match.opponent) set.add(match.opponent);
    }
    return [...set];
  }, [openChallenges, myLiveMatch, match]);
  const profiles = useWalletProfiles(lobbyWallets);
  const records = useChessRecords(lobbyWallets);

  // Keep the lobby honest while it is on screen.
  useEffect(() => {
    if (inMatch) return;
    // Every move in every running game is an UPDATE on this table, and none of
    // them changes the lobby. Accepting a challenge leaves ply at 0, so a row
    // that is active with ply > 0 is a move and is skipped. The rest are
    // coalesced so a burst of lobby events costs one refetch.
    let timer: ReturnType<typeof setTimeout> | null = null;
    let recordsDirty = false;
    const flush = () => {
      timer = null;
      void queryClient.invalidateQueries({ queryKey: [OPEN_QUERY_KEY] });
      void queryClient.invalidateQueries({ queryKey: [MINE_QUERY_KEY] });
      if (recordsDirty) {
        recordsDirty = false;
        // Records move when a match finishes; prefix match catches every set.
        void queryClient.invalidateQueries({ queryKey: ['chess-records'] });
      }
    };
    const channel = supabase
      .channel('chess-lobby')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'chess_matches' }, (payload) => {
        const row = payload.new as Partial<ChessMatch> | undefined;
        if (payload.eventType === 'UPDATE' && row?.status === 'active' && (row.ply ?? 0) > 0) return;
        if (payload.eventType === 'UPDATE' && row?.status === 'finished') recordsDirty = true;
        if (!timer) timer = setTimeout(flush, 1000);
      })
      .subscribe((status) => {
        if (status === 'SUBSCRIBED') {
          recordsDirty = true;
          if (!timer) flush();
        }
      });
    return () => {
      if (timer) clearTimeout(timer);
      void supabase.removeChannel(channel);
    };
  }, [inMatch, queryClient]);

  // The game owns the viewport while a match is up, same as ArcadeGamePage.
  useEffect(() => {
    if (!inMatch) return;
    const releaseScroll = lockBodyScroll('ArcadeChessOnlinePage');
    setBackgroundPaused(true);
    return () => {
      releaseScroll();
      scheduleBackgroundResume();
    };
  }, [inMatch]);

  // ------------------------------------------------------- frame messaging
  const postToFrame = useCallback((message: Record<string, unknown>) => {
    // '*' is unavoidable and harmless here: an opaque-origin frame HAS no
    // origin to name, and the payload holds nothing secret — FENs and moves
    // of a publicly readable game.
    frameRef.current?.contentWindow?.postMessage({ source: HOST_SOURCE, ...message }, '*');
  }, []);

  /** (Re)start the frame from the match as the server tells it. Also the
   * desync cure — the board resets to the authoritative FEN. */
  const startFrame = useCallback(
    (current: ChessMatch) => {
      if (!wallet) return;
      const color = current.white_wallet === wallet ? 'w' : 'b';
      const opponentWallet = current.white_wallet === wallet ? current.black_wallet : current.white_wallet;
      // Read the cache directly rather than depending on the profiles map:
      // this callback feeds two effects, and a dependency whose identity
      // changes on every profile load would have them resubscribing for no
      // reason. Cache miss just means the short address — the name is nicety,
      // the start must not wait on it.
      const opponentProfile = opponentWallet
        ? (queryClient.getQueryData(['wallet-profile', opponentWallet]) as DeHubUser | undefined)
        : undefined;
      const clocks = liveClock(current);
      postToFrame({
        type: 'start',
        color,
        clockMs: current.clock_initial_ms,
        // Mid-game (a reload, a desync) the board opens from the live
        // position; fresh games open from the variant's start.
        fen: current.ply > 0 ? current.fen : current.start_fen ?? undefined,
        opponent: profileName(opponentProfile, opponentWallet),
      });
      postToFrame({ type: 'clock', whiteMs: clocks.whiteMs, blackMs: clocks.blackMs });
      startedAtPly.current = current.ply;
      relayedPly.current = current.ply - 1;
    },
    [postToFrame, queryClient, wallet],
  );

  // What the frame tells us. Registered for the life of the match view.
  useEffect(() => {
    if (!inMatch) return;
    const onMessage = (event: MessageEvent) => {
      const data = event.data as { source?: string; type?: string; [key: string]: unknown } | null;
      if (!data || data.source !== GAME_SOURCE) return;
      // Only the board's own frame may speak here: the `source` name in the
      // payload is something any page holding this window could write.
      if (event.source !== frameRef.current?.contentWindow) return;

      if (data.type === 'bridge-ready') {
        startedAtPly.current = null;
        setFrameEpoch(n => n + 1);
        return;
      }
      if (data.type === 'exit') {
        setMatch(null);
        return;
      }
      if (!match) return;

      if (data.type === 'move') {
        void (async () => {
          const result = await invokeChess({
            action: 'move',
            matchId: match.id,
            from: data.from,
            to: data.to,
            promotion: data.promotion ?? undefined,
          });
          if (result.match) {
            setMatch(result.match);
            const clocks = liveClock(result.match);
            postToFrame({ type: 'clock', whiteMs: clocks.whiteMs, blackMs: clocks.blackMs });
            relayedPly.current = result.match.ply - 1;
            if (result.match.status === 'finished') {
              postToFrame({ type: 'result', winner: result.match.winner, reason: result.match.end_reason });
            }
          } else if (result.error) {
            // The server refused a move the board believed in: the boards
            // disagree, and the server wins. Reset from its position.
            toast.error(result.error);
            const fresh = await refreshMatch(match.id);
            if (fresh) {
              setMatch(fresh);
              startFrame(fresh);
            }
          }
        })();
        return;
      }
      if (data.type === 'resign') {
        void invokeChess({ action: 'resign', matchId: match.id }).then((result) => {
          if (result.match) setMatch(result.match);
        });
        return;
      }
      if (data.type === 'desync') {
        void refreshMatch(match.id).then((fresh) => {
          if (fresh) {
            setMatch(fresh);
            startFrame(fresh);
          }
        });
      }
      // 'game-ended' is deliberately unused: every ending the host must act
      // on is either this side's own call (move, resign) or arrives from the
      // server as a match UPDATE. The frame's opinion is not a verdict.
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, [inMatch, match, postToFrame, startFrame]);

  // Hand the board over once both sides are ready.
  useEffect(() => {
    if (!frameEpoch || !match || (match.status !== 'active' && match.status !== 'finished')) return;
    if (startedAtPly.current !== null) return;
    startFrame(match);
    if (match.status === 'finished') {
      postToFrame({ type: 'result', winner: match.winner, reason: match.end_reason });
    }
  }, [frameEpoch, match, startFrame, postToFrame]);

  // The match feed: the opponent's moves and the server's verdicts.
  useEffect(() => {
    if (!match?.id || !wallet) return;
    const channel = supabase
      .channel(`chess-match-${match.id}`)
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'chess_moves', filter: `match_id=eq.${match.id}` },
        (payload) => {
          const row = payload.new as ChessMoveRow;
          if (row.ply <= relayedPly.current) return;
          if (row.wallet === wallet) {
            relayedPly.current = row.ply;
            return;
          }
          relayedPly.current = row.ply;
          postToFrame({ type: 'opponent-move', from: row.from_sq, to: row.to_sq, promotion: row.promotion ?? undefined });
          if (row.white_ms !== null && row.black_ms !== null) {
            postToFrame({ type: 'clock', whiteMs: row.white_ms, blackMs: row.black_ms });
          }
        },
      )
      .on(
        'postgres_changes',
        { event: 'UPDATE', schema: 'public', table: 'chess_matches', filter: `id=eq.${match.id}` },
        (payload) => {
          const next = payload.new as ChessMatch;
          setMatch((current) => (current && current.id === next.id ? next : current));
          if (next.status === 'finished') {
            postToFrame({ type: 'result', winner: next.winner, fen: next.fen, reason: next.end_reason });
          }
        },
      )
      .subscribe();
    return () => {
      void supabase.removeChannel(channel);
    };
  }, [match?.id, postToFrame, wallet]);

  // The flag watch. The server is the only judge, but somebody has to ask:
  // when the opponent's clock has been dry for two seconds, claim it.
  useEffect(() => {
    if (!match || match.status !== 'active' || !wallet) return;
    const myColor = match.white_wallet === wallet ? 'w' : 'b';
    if (match.turn === myColor) return;
    const timer = window.setInterval(() => {
      const clocks = liveClock(match);
      const opponentMs = match.turn === 'w' ? clocks.whiteMs : clocks.blackMs;
      const dryForMs = match.last_move_at
        ? Date.now() - new Date(match.last_move_at).getTime() - (match.turn === 'w' ? match.white_ms ?? 0 : match.black_ms ?? 0)
        : 0;
      if (opponentMs > 0 || dryForMs < 2000) return;
      if (Date.now() - claimedAt.current < 10_000) return;
      claimedAt.current = Date.now();
      void invokeChess({ action: 'claim-timeout', matchId: match.id }).then((result) => {
        if (result.match) setMatch(result.match);
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [match, wallet]);

  // ------------------------------------------------------------- actions
  async function refreshMatch(id: string): Promise<ChessMatch | null> {
    const { data } = await supabase
      // eslint-disable-next-line @typescript-eslint/no-explicit-any -- table is newer than the generated types
      .from('chess_matches' as any)
      .select('*')
      .eq('id', id)
      .maybeSingle();
    return (data as unknown as ChessMatch) ?? null;
  }

  const enterMatch = useCallback((next: ChessMatch) => {
    setFrameEpoch(0);
    startedAtPly.current = null;
    relayedPly.current = -1;
    setMatch(next);
  }, []);

  const createChallenge = useCallback(async () => {
    setBusy(true);
    const result = await invokeChess({ action: 'create', clockMs, variant, stakeDhb: 0 });
    setBusy(false);
    if (result.match) enterMatch(result.match);
    else if (result.error) toast.error(result.error);
  }, [clockMs, enterMatch, variant]);

  const joinChallenge = useCallback(
    async (target: ChessMatch) => {
      setBusy(true);
      const result = await invokeChess({ action: 'join', matchId: target.id });
      setBusy(false);
      if (result.match) enterMatch(result.match);
      else if (result.error) {
        toast.error(result.error);
        void queryClient.invalidateQueries({ queryKey: [OPEN_QUERY_KEY] });
      }
    },
    [enterMatch, queryClient],
  );

  const cancelChallenge = useCallback(
    async (target: ChessMatch) => {
      setBusy(true);
      const result = await invokeChess({ action: 'cancel', matchId: target.id });
      setBusy(false);
      if (result.error) toast.error(result.error);
      if (match?.id === target.id) setMatch(null);
      void queryClient.invalidateQueries({ queryKey: [OPEN_QUERY_KEY] });
    },
    [match?.id, queryClient],
  );

  // ------------------------------------------------------------- rendering
  if (inMatch) {
    const waiting = match.status === 'open';
    const finished = match.status === 'finished';
    return (
      <div className="fixed inset-0 z-[100] bg-black">
        <SEOHead title={"Online match | Crownfall | Riftn Arcade"} noindex />
        <iframe
          ref={frameRef}
          src={FRAME_URL}
          title={"Crownfall: online match"}
          className="h-full w-full border-0"
          allow="fullscreen; autoplay; gamepad"
          sandbox={ARCADE_SANDBOX}
        />
        <GameTokens title="Crownfall" path="/arcade/kings-gambit/online" className="absolute right-3 top-3 z-20 lg:bottom-4 lg:left-4 lg:right-auto lg:top-auto" />
        <GameVoiceBar className="right-3 top-[60px] lg:right-4 lg:top-4" />
        {/* No host boot readout here: the game paints its own loading screen
            (the figure count), and in online mode the waiting slate follows
            it. A second bar on top was the thing being loaded twice. */}
        {waiting ? (
          <div className="absolute inset-x-0 bottom-8 z-20 flex justify-center">
            <div data-keep-dark className="pointer-events-auto flex items-center gap-4 rounded-xl bg-zinc-900/95 py-2 pl-4 pr-2 ring-1 ring-white/10">
              <span className="flex items-center gap-2 text-[13px] text-zinc-200">
                <Loader2 className="h-3.5 w-3.5 animate-spin" />{_copy("copy.732d77e12c28", { defaultValue: " Waiting for an opponent…" })}</span>
              <button
                type="button"
                disabled={busy}
                onClick={() => void cancelChallenge(match)}
                className="rounded-lg bg-zinc-800 px-3 py-2 text-[13px] font-semibold text-zinc-200 transition-colors hover:bg-zinc-700 disabled:opacity-50"
              >{_copy("copy.164546a9c548", { defaultValue: "Withdraw" })}</button>
            </div>
          </div>
        ) : null}
        {finished ? (
          <div data-keep-dark className="absolute inset-x-3 bottom-8 z-20 mx-auto flex max-h-[calc(100%-4rem)] max-w-sm flex-col items-center gap-3 overflow-y-auto overscroll-contain rounded-xl bg-zinc-900/95 p-3 ring-1 ring-white/10">
            <EndBoard game="kings-gambit" match={match.id} className="w-full" />
            <KitButton className="pointer-events-auto" onClick={() => setMatch(null)}>{_copy("copy.5a398d82529e", { defaultValue: "Back to the lobby" })}</KitButton>
          </div>
        ) : null}
      </div>
    );
  }

  const rival = myLiveMatch ? otherPlayer(myLiveMatch, wallet) : null;
  return (
    <div data-glass-page data-theme-page-surface className="relative z-[1] min-h-screen bg-black">
      <SEOHead
        title={"Play online | Crownfall | Riftn Arcade"}
        description={_copy("copy.f627491c1ceb", { defaultValue: "Challenge another player to cinematic 3D chess. Open a challenge or accept one from the lobby." })}
        noindex
      />
      <div className="mx-auto max-w-2xl px-3 pt-3 max-sm:[html:is([data-theme=system],[data-theme=immersive],[data-theme=minimal],[data-theme=light])_&]:px-0">
        <PageIsland title="Crownfall" icon={<Crown />} backFallback="/arcade/kings-gambit" className="top-0"
          actions={<GameTokens title="Crownfall" path="/arcade/kings-gambit/online" />} />
        <PageBody>
          <div data-keep-dark className="relative mb-3 flex min-h-40 items-end overflow-hidden rounded-2xl p-3">
            <img src="/arcade/crownfall.svg" alt="" className="absolute inset-0 h-full w-full object-cover" />
            <div aria-hidden className="absolute inset-0" style={{ background: 'linear-gradient(transparent, #030712 98%)' }} />
            <Link to="/arcade/kings-gambit" data-on-media className="relative flex min-h-11 items-center text-[13px] font-medium text-white underline-offset-2 hover:underline">{_copy("copy.c1cb588cc55c", { defaultValue: "Play the computer instead" })}</Link>
          </div>

          {!wallet ? (
            <PageSection>
              <PageEmpty
                icon="arcade"
                title={t('arcade.chessSignIn')}
                action={<KitButton onClick={() => askSignIn({ path: `/arcade/kings-gambit/online${window.location.search}` })}>{t('games.signIn', { defaultValue: 'Sign in' })}</KitButton>}
              />
            </PageSection>
          ) : (
            <>
              {myLiveMatch ? (
                <PageSection>
                  <button type="button" onClick={() => enterMatch(myLiveMatch)} className="flex w-full items-center gap-3 text-left">
                    <span className="min-w-0 flex-1 text-sm font-medium text-white">
                      {myLiveMatch.status === 'active'
                        ? _copy("copy.65bc4474f7ea", { defaultValue: "Your battle with {{value1}} is under way", value1: profileName(profiles[rival ?? ''], rival) })
                        : _copy("copy.1700ca3eae6a", { defaultValue: "Your challenge is still open" })}
                    </span>
                    <ChevronRight aria-hidden className="h-4 w-4 shrink-0 text-zinc-400 rtl:rotate-180" />
                  </button>
                </PageSection>
              ) : null}

              <PageSection title={_copy("copy.626282c72046", { defaultValue: "Open a challenge" })}>
                <div className="flex flex-wrap gap-2">
                  {CLOCK_CHOICES.map((choice) => (
                    <button
                      key={choice.ms}
                      type="button"
                      data-kit-chip
                      data-size="sm"
                      data-active={clockMs === choice.ms || undefined}
                      aria-pressed={clockMs === choice.ms}
                      onClick={() => setClockMs(choice.ms)}
                    >
                      {choice.label}
                    </button>
                  ))}
                  <button
                    type="button"
                    data-kit-chip
                    data-size="sm"
                    data-active={variant === 'kings-gambit' || undefined}
                    aria-pressed={variant === 'kings-gambit'}
                    onClick={() => setVariant(variant === 'kings-gambit' ? 'standard' : 'kings-gambit')}
                    title={_copy("copy.c72fc4eba330", { defaultValue: "Start with 1.e4 e5 2.f4" })}
                  >
                    {_copy("copy.d8548d6fc0b9", { defaultValue: "King's Gambit opening" })}
                  </button>
                </div>
                <KitButton className="mt-3 w-full" disabled={busy} onClick={() => void createChallenge()}>
                  {t('arcade.chessChallenge')}
                </KitButton>
              </PageSection>

              <PageSection title={_copy("copy.ed0a60f493af", { defaultValue: "Open challenges" })}>
                {lobbyLoading ? (
                  <PageRowsLoading rows={3} bare />
                ) : lobbyFailed && !openChallenges.length ? (
                  <LoadFailed onRetry={refetchLobby} />
                ) : openChallenges.length === 0 ? (
                  <p className="py-4 text-center text-sm text-zinc-300">{t('arcade.chessNoOne')}</p>
                ) : (
                  // Local provider: this route lives outside AppLayout, so the
                  // app-level TooltipProvider never wraps it, and BadgeIcon's
                  // tooltip needs one.
                  <TooltipProvider>
                    <div className="divide-y divide-white/10">
                      {openChallenges.map((challenge) => (
                        <ChallengeRow
                          key={challenge.id}
                          match={challenge}
                          profile={profiles[challenge.created_by]}
                          record={records[challenge.created_by]}
                          mine={challenge.created_by === wallet}
                          busy={busy}
                          onJoin={(target) => void joinChallenge(target)}
                          onCancel={(target) => void cancelChallenge(target)}
                        />
                      ))}
                    </div>
                  </TooltipProvider>
                )}
              </PageSection>
            </>
          )}

          {/* The ladder, and deliberately OUTSIDE the sign-in gate above: it is
              the best argument this page has for signing in, and hiding it from
              the people who have not yet is hiding the reason to.

              Its own TooltipProvider for the same reason the challenge list has
              one: this route lives outside AppLayout, so nothing above it
              supplies the context BadgeIcon's tooltip needs. */}
          <PageSection>
            <TooltipProvider>
              <ArcadeLeaderboard slug="kings-gambit" wallet={wallet} limit={10} />
            </TooltipProvider>
          </PageSection>
        </PageBody>
      </div>
    </div>
  );
}
