import { useEffect, useMemo, useRef, type RefObject } from 'react';
import { useTranslation } from 'react-i18next';
import Close from '@/components/ui/cut-icons/close';
import Like from '@/components/ui/cut-icons/like';
import { useAuth } from '@/contexts/AuthContext';
import { useFeatureRequests, useUserVotes, useVoteFeatureRequest, type FeatureRequest } from '@/hooks/use-feature-requests';
import { formatCount } from '@/lib/format-count';
import type { Walk } from './walk';

/**
 * What people have asked for: painted on the boards inside the Town Hall, and
 * as a list to vote on for whoever taps one. The app signs in by itself and not
 * on this page, so there the list is only for reading.
 */
export default function TownBoard({ walk, embedded, open, signIn, onClose }: { walk: RefObject<Walk | null>; embedded: boolean; open: boolean; signIn: () => void; onClose: () => void }) {
  const { t, i18n } = useTranslation(), { walletAddress } = useAuth(), panel = useRef<HTMLElement>(null);
  const fresh = useFeatureRequests('newest', 'all', ''), most = useFeatureRequests('most_voted', 'all', ''), votes = useUserVotes(), vote = useVoteFeatureRequest();
  const newest = useMemo(() => fresh.data?.pages[0]?.slice(0, 5) ?? [], [fresh.data]), wanted = useMemo(() => most.data?.pages[0]?.slice(0, 5) ?? [], [most.data]);
  const words = { newest: t('square.boardNewest', 'Newest requests'), wanted: t('square.boardWanted', 'Most wanted'), title: t('square.boardTitle', 'Town Hall'), ask: t('square.boardAsk', 'What should we build next?'), tap: embedded && !walletAddress ? t('square.boardOpen', 'See what people asked for') : t('square.boardTap', 'Tap to vote') };
  const rtl = i18n.dir() === 'rtl';
  useEffect(() => {
    const brief = (rows: FeatureRequest[]) => rows.map(({ id, title, vote_count }) => ({ id, title, votes: vote_count }));
    walk.current?.board({ newest: brief(newest), wanted: brief(wanted), words, rtl });
    // The words only change with the language.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [walk, newest, wanted, rtl, i18n.language]);
  useEffect(() => { if (open) panel.current?.focus({ preventScroll: true }); }, [open]);

  if (!open) return null;
  const mine = votes.data ?? {}, list = (head: string, rows: FeatureRequest[]) => <div>
    <h3>{head}</h3>
    <ul>{rows.map(({ id, title, vote_count }) => <li key={id}>
      <a href={`/app/features?feature=${id}`} target="_blank" rel="noopener" dir="auto" onClick={event => { if (embedded) event.preventDefault(); }}>{title}</a>
      {embedded && !walletAddress ? <span>{formatCount(vote_count)}</span>
        : <button aria-pressed={mine[id] === 1} aria-label={t('square.boardVote', { defaultValue: 'Vote for {{title}}', title })} disabled={vote.isPending}
          onClick={() => walletAddress ? vote.mutate({ featureRequestId: id, voteType: 1, currentVote: mine[id] }) : signIn()}><Like size={18} />{formatCount(vote_count)}</button>}
    </li>)}</ul>
  </div>;
  return <section ref={panel} tabIndex={-1} className="square-panel square-board" aria-label={words.ask} onKeyDown={event => { if (event.key === 'Escape') onClose(); }}>
    <header><h2>{words.ask}</h2><button className="square-icon" aria-label={t('common.close', 'Close')} onClick={onClose}><Close /></button></header>
    {newest.length + wanted.length ? <>{list(words.wanted, wanted)}{list(words.newest, newest)}</>
      : <p role="status">{fresh.isError ? t('square.boardLost', 'The requests could not be loaded. Try again in a moment') : t('square.boardLoading', 'Getting the requests…')}</p>}
  </section>;
}
