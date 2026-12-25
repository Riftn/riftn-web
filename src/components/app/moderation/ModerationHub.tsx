/**
 * The body of Decentralized Moderation: open ban appeals to vote on, posts the
 * community voted down, Public Chat lines voted out and banned accounts with
 * their reason. Used by /moderation and by the Home "Moderate" feed.
 */
import { useState, type ReactNode } from 'react';
import { ConfirmTick } from '@/components/ui/confirm-tick';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { Loader2 } from 'lucide-react';
import { KitButton, PageEmpty, PageTabs, PageSection } from '@/components/app/page-kit/PageKit';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { PostCard } from '@/components/app/cards/PostCard';
import { ImageCard } from '@/components/app/cards/ImageCard';
import { VideoCard } from '@/components/app/cards/VideoCard';
import { useAuth } from '@/contexts/AuthContext';
import { buildAvatarUrl } from '@/lib/media-url';
import { formatCount } from '@/lib/format-count';
import { formatTimeAgo } from '@/lib/feed-utils';
import { mapNFTToFeedItem } from '@/lib/nft-to-feed-item';
import { cn } from '@/lib/utils';
import { MODERATION_COPY, type ModerationCopyKey } from '@/lib/moderation-copy';
import {
  DEFAULT_RULES,
  moderationProfilePath,
  personName,
  useAppeals,
  useAppealVote,
  useBannedAccounts,
  useDownvotedPosts,
  useHiddenChatLines,
  useModerationOverview,
  type AppealChoice,
  type BanAppeal,
  type ModerationOverview,
  type ModerationPerson,
} from '@/lib/moderation';
import type { ImagePost, TextPost, VideoItem } from '@/types/feed.types';

export type ModerationTab = 'appeals' | 'posts' | 'chat' | 'banned';


export function useModerationCopy() {
  const { t, i18n } = useTranslation();
  const copy = MODERATION_COPY as Record<string, string>;
  const tx = (key: ModerationCopyKey, opts?: Record<string, unknown>) =>
    t(`moderationPage.${key}`, { defaultValue: copy[key], ...opts });
  /** Plural line with the number written short (1.2K), e.g. "1.2K votes". */
  const txn = (key: 'votes' | 'voters', count: number) =>
    t(`moderationPage.${key}`, {
      count,
      n: formatCount(count),
      defaultValue_one: copy[`${key}_one`],
      defaultValue_other: copy[`${key}_other`],
      defaultValue: copy[`${key}_other`],
    });
  return { tx, txn, lang: i18n.language };
}

function formatDay(iso: string | null | undefined, lang: string) {
  if (!iso) return '';
  try {
    return new Date(iso).toLocaleDateString(lang, { day: 'numeric', month: 'short', year: 'numeric' });
  } catch {
    return iso.slice(0, 10);
  }
}

function formatUntil(iso: string, lang: string) {
  const ms = new Date(iso).getTime() - Date.now();
  if (!Number.isFinite(ms) || ms <= 0) return formatDay(iso, lang);
  const hours = Math.max(1, Math.round(ms / 3_600_000));
  try {
    const rtf = new Intl.RelativeTimeFormat(lang, { numeric: 'auto' });
    return hours >= 48 ? rtf.format(Math.round(hours / 24), 'day') : rtf.format(hours, 'hour');
  } catch {
    return formatDay(iso, lang);
  }
}

function PersonAvatar({ person, size = 40 }: { person: ModerationPerson; size?: number }) {
  const src = buildAvatarUrl(person.address, person.avatarImageUrl ?? undefined, size * 2);
  const name = personName(person);
  return (
    <Avatar style={{ width: size, height: size }}>
      {src ? <AvatarImage src={src} alt="" /> : null}
      <AvatarFallback className="bg-zinc-700 text-[13px] font-semibold text-white">
        {name.replace('@', '').charAt(0).toUpperCase()}
      </AvatarFallback>
    </Avatar>
  );
}

function PersonLine({ person, meta }: { person: ModerationPerson; meta?: ReactNode }) {
  return (
    <Link to={moderationProfilePath(person)} className="flex min-w-0 items-center gap-3">
      <PersonAvatar person={person} />
      <div className="min-w-0">
        <p className="truncate text-[14px] font-semibold leading-tight text-white">{personName(person)}</p>
        {meta ? <p className="mt-0.5 truncate text-[12px] leading-tight opacity-70">{meta}</p> : null}
      </div>
    </Link>
  );
}

function Row({ children, className, ...rest }: { children: ReactNode; className?: string } & Record<string, unknown>) {
  return (
    <div data-moderation-row className={cn('border-b border-white/10 pb-3 last:border-b-0', className)} {...rest}>
      {children}
    </div>
  );
}

function ReasonLine({ reason }: { reason: string }) {
  const { tx } = useModerationCopy();
  return (
    <p className="mt-2 text-[13px] leading-snug">
      <span className="font-semibold text-white">{tx('reason')}: </span>
      <span className="opacity-80">{reason?.trim() || tx('noReason')}</span>
    </p>
  );
}

function LoadMore({ show, busy, onClick }: { show: boolean; busy: boolean; onClick: () => void }) {
  const { tx } = useModerationCopy();
  if (!show) return null;
  return (
    <div className="flex justify-center pt-1">
      <KitButton variant="quiet" onClick={onClick} disabled={busy}>
        {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : tx('loadMore')}
      </KitButton>
    </div>
  );
}

function ListState({ loading, error, onRetry }: { loading: boolean; error: boolean; onRetry: () => void }) {
  const { tx } = useModerationCopy();
  if (loading) {
    return (
      <div className="space-y-3" aria-busy="true">
        {[0, 1, 2].map((i) => (
          <div key={i} className="h-24 rounded-xl theme-skeleton animate-pulse" />
        ))}
      </div>
    );
  }
  if (error) {
    return <PageEmpty title={tx('loadFailed')} action={<KitButton variant="quiet" onClick={onRetry}>{tx('retry')}</KitButton>} />;
  }
  return null;
}

// ── Appeals ─────────────────────────────────────────────────────────────────

function TallyBar({ appeal }: { appeal: BanAppeal }) {
  const { tx, txn } = useModerationCopy();
  const { unbanWeight, keepWeight, unbanVoters, keepVoters } = appeal.tally;
  const total = unbanWeight + keepWeight;
  // No votes yet: an empty bar with "0 votes, 0 people" twice says nothing.
  if (!total) return null;
  const unbanPct = Math.round((unbanWeight / total) * 100);
  return (
    <div className="mt-3" data-appeal-tally>
      <div className="flex h-2 overflow-hidden rounded-full" style={{ background: 'var(--kit-hairline)' }}>
        <div className="h-full transition-[width] duration-300 motion-reduce:transition-none" style={{ width: `${unbanPct}%`, background: 'var(--tint-accent, #fff)' }} />
      </div>
      <div className="mt-1.5 flex justify-between gap-3 text-[12px] leading-snug opacity-80">
        <span>
          <span className="font-semibold">{tx('unban')}</span> · {txn('votes', unbanWeight)} · {txn('voters', unbanVoters)}
        </span>
        <span className="text-right">
          <span className="font-semibold">{tx('keep')}</span> · {txn('votes', keepWeight)} · {txn('voters', keepVoters)}
        </span>
      </div>
    </div>
  );
}

function AppealCard({ appeal, overview }: { appeal: BanAppeal; overview?: ModerationOverview }) {
  const { tx, lang } = useModerationCopy();
  const { isAuthenticated, openLoginModal } = useAuth();
  const vote = useAppealVote();
  const mine = appeal.myVote;
  const [cheer, setCheer] = useState(0);
  const me = overview?.me ?? null;
  const rules = overview?.rules ?? DEFAULT_RULES;
  const isOpen = appeal.status === 'open';
  const isOwn = !!me && me.appeal?.id === appeal.id;

  const cast = (choice: AppealChoice) => {
    if (!isAuthenticated) {
      openLoginModal({ intent: 'login', path: '/moderation' });
      return;
    }
    if (vote.isPending) return;
    const next = mine === choice ? null : choice;
    setCheer((taps) => taps + 1);
    vote.mutate(
      { id: appeal.id, choice: next, weight: me?.weight ?? 1 },
      {
        onError: (err: unknown) => {
          toast.error((err as Error)?.message || tx('voteFailed'));
        },
      },
    );
  };

  const statusLine = isOpen
    ? tx('endsIn', { time: formatUntil(appeal.closesAt, lang) })
    : appeal.status === 'passed'
      ? tx('endedPassed')
      : appeal.status === 'failed'
        ? tx('endedFailed')
        : tx('endedVoid');

  return (
    <Row data-appeal-card={appeal.id}>
      <PersonLine person={appeal.user} meta={appeal.bannedAt ? tx('bannedOn', { date: formatDay(appeal.bannedAt, lang) }) : undefined} />
      <ReasonLine reason={appeal.banReason} />
      <p className="mt-2 text-[13px] font-semibold leading-snug text-white">{tx('theyWrite')}</p>
      <p className="mt-0.5 whitespace-pre-line break-words text-[13px] leading-snug opacity-80">{appeal.statement}</p>
      <TallyBar appeal={appeal} />
      <p className="mt-2 text-[12px] leading-tight opacity-70">
        {statusLine}
        {isOpen ? ` · ${tx('quorumNote', { count: rules.quorumVoters })}` : ''}
      </p>
      {isOpen && !isOwn ? (
        <div className="mt-3">
          <div className="flex gap-2">
            {(['unban', 'keep'] as AppealChoice[]).map((choice) => (
              <button
                key={choice}
                type="button"
                data-kit-chip
                data-active={mine === choice ? 'true' : undefined}
                aria-pressed={mine === choice}
                disabled={isAuthenticated && !!me && !me.canVote}
                onClick={() => cast(choice)}
                className="h-10 flex-1 justify-center gap-1.5 text-[14px] font-semibold"
              >
                {mine === choice && <ConfirmTick cheer={cheer} sparks={false} />}
                {tx(choice)}
              </button>
            ))}
          </div>
        </div>
      ) : null}
    </Row>
  );
}

/** Who can vote, said once above the list instead of on every card. */
function VoteNote({ overview }: { overview?: ModerationOverview }) {
  const { tx } = useModerationCopy();
  const { isAuthenticated } = useAuth();
  const me = overview?.me;
  if (isAuthenticated && !me) return null;
  return <p className="text-[13px] leading-snug opacity-70">{!isAuthenticated ? tx('signInToVote') : me?.canVote ? tx('yourVote', { count: me.weight }) : tx('needBadge')}</p>;
}

function AppealsList({ overview }: { overview?: ModerationOverview }) {
  const { tx } = useModerationCopy();
  const [which, setWhich] = useState<'open' | 'closed'>('open');
  const q = useAppeals(which);
  const items = (q.data?.pages ?? []).flatMap((p) => p.items);
  return (
    <div className="space-y-3" data-moderation-list="appeals">
      <PageTabs
        size="sm"
        value={which}
        onChange={setWhich}
        tabs={[
          { id: 'open', label: tx('open') },
          { id: 'closed', label: tx('closed') },
        ]}
      />
      {q.isLoading || q.isError ? (
        <ListState loading={q.isLoading} error={q.isError} onRetry={() => q.refetch()} />
      ) : items.length === 0 ? (
        <PageEmpty
          icon="moderation"
          title={which === 'open' ? tx('noAppealsTitle') : tx('noClosedTitle')}
          body={which === 'open' ? tx('noAppealsBody') : undefined}
        />
      ) : (
        <>
          {which === 'open' && <VoteNote overview={overview} />}
          {items.map((a) => <AppealCard key={a.id} appeal={a} overview={overview} />)}
        </>
      )}
      <LoadMore show={!!q.hasNextPage} busy={q.isFetchingNextPage} onClick={() => q.fetchNextPage()} />
    </div>
  );
}

// ── Downvoted posts ─────────────────────────────────────────────────────────

export function DownvotedPostsList() {
  const { tx } = useModerationCopy();
  const q = useDownvotedPosts();
  const items = (q.data?.pages ?? []).flatMap((p) => p.items).map(mapNFTToFeedItem);
  if (q.isLoading || q.isError) return <ListState loading={q.isLoading} error={q.isError} onRetry={() => q.refetch()} />;
  if (!items.length) return <PageEmpty icon="moderation" title={tx('noPostsTitle')} />;
  return (
    <div className="space-y-3" data-moderation-list="posts">
      {items.map((item) => (
        <div
          key={`downvoted-${item.id}`}
          data-feed-item
          data-cinematic={item.type === 'video' ? 'video' : item.type === 'image' ? 'image' : 'post'}
          className="border-b border-white/10 pb-3 last:border-b-0"
        >
          {item.type === 'video' ? (
            <VideoCard video={item as VideoItem} />
          ) : item.type === 'image' ? (
            <ImageCard post={item as ImagePost} />
          ) : (
            <PostCard post={item as TextPost} />
          )}
        </div>
      ))}
      <LoadMore show={!!q.hasNextPage} busy={q.isFetchingNextPage} onClick={() => q.fetchNextPage()} />
    </div>
  );
}

// ── Public Chat lines ───────────────────────────────────────────────────────

function ChatLinesList() {
  const { tx } = useModerationCopy();
  const q = useHiddenChatLines();
  const items = (q.data?.pages ?? []).flatMap((p) => p.items);
  if (q.isLoading || q.isError) return <ListState loading={q.isLoading} error={q.isError} onRetry={() => q.refetch()} />;
  if (!items.length) return <PageEmpty icon="messages" title={tx('noChatTitle')} />;
  return (
    <div className="space-y-3" data-moderation-list="chat">
      {items.map((line) => (
        <Row key={line.id}>
          <PersonLine person={line.author} meta={line.hiddenAt ? formatTimeAgo(line.hiddenAt) : undefined} />
          <p className="mt-2 whitespace-pre-line break-words text-[14px] leading-snug text-white">
            {line.content || <span className="opacity-70">{tx('mediaLine')}</span>}
          </p>
          <p className="mt-2 text-[12px] leading-tight opacity-70">
            {tx('hiddenBy', { n: formatCount(line.downvotes) })}
          </p>
        </Row>
      ))}
      <LoadMore show={!!q.hasNextPage} busy={q.isFetchingNextPage} onClick={() => q.fetchNextPage()} />
    </div>
  );
}

// ── Banned accounts ─────────────────────────────────────────────────────────

function BannedList() {
  const { tx, lang } = useModerationCopy();
  const q = useBannedAccounts();
  const items = (q.data?.pages ?? []).flatMap((p) => p.items);
  if (q.isLoading || q.isError) return <ListState loading={q.isLoading} error={q.isError} onRetry={() => q.refetch()} />;
  if (!items.length) return <PageEmpty icon="moderation" title={tx('noBannedTitle')} />;
  const statusKey = { open: 'appealStatusOpen', passed: 'appealStatusPassed', failed: 'appealStatusFailed', void: 'appealStatusVoid' } as const;
  return (
    <div className="space-y-3" data-moderation-list="banned">
      {items.map((b) => (
        <Row key={b.address}>
          <div className="flex items-center justify-between gap-3">
            <PersonLine person={b} meta={b.bannedAt ? tx('bannedOn', { date: formatDay(b.bannedAt, lang) }) : undefined} />
            {b.appeal ? (
              <span data-kit-chip data-size="sm" data-active={b.appeal.status === 'open' ? 'true' : undefined} className="shrink-0">
                {tx(statusKey[b.appeal.status])}
              </span>
            ) : null}
          </div>
          <ReasonLine reason={b.reason} />
        </Row>
      ))}
      <LoadMore show={!!q.hasNextPage} busy={q.isFetchingNextPage} onClick={() => q.fetchNextPage()} />
    </div>
  );
}

// ── The hub ─────────────────────────────────────────────────────────────────

export function ModerationTabs({ value, onChange, counts }: { value: ModerationTab; onChange: (t: ModerationTab) => void; counts?: ModerationOverview['counts'] }) {
  const { tx } = useModerationCopy();
  return (
    <PageTabs
      value={value}
      onChange={onChange}
      tabs={[
        { id: 'appeals', label: tx('tabAppeals'), count: counts?.openAppeals || undefined },
        { id: 'posts', label: tx('tabPosts'), count: counts?.posts || undefined },
        { id: 'chat', label: tx('tabChat'), count: counts?.chat || undefined },
        { id: 'banned', label: tx('tabBanned'), count: counts?.banned || undefined },
      ]}
    />
  );
}

export function ModerationTabBody({ tab, overview }: { tab: ModerationTab; overview?: ModerationOverview }) {
  return (
    <PageSection as="div">
      {tab === 'posts' ? <DownvotedPostsList />
        : tab === 'chat' ? <ChatLinesList />
          : tab === 'banned' ? <BannedList />
            : <AppealsList overview={overview} />}
    </PageSection>
  );
}

/** The Home "Moderate" feed: same tabs as the page, with a link to it. */
export function ModerateFeed() {
  const { tx } = useModerationCopy();
  const { isAuthenticated } = useAuth();
  const overview = useModerationOverview(isAuthenticated);
  const [tab, setTab] = useState<ModerationTab>('appeals');
  return (
    <div className="space-y-3" data-moderate-feed>
      <div className="flex items-center justify-between gap-3">
        <ModerationTabs value={tab} onChange={setTab} counts={overview.data?.counts} />
      </div>
      <ModerationTabBody tab={tab} overview={overview.data} />
      <div className="flex justify-center pt-2">
        <Link to="/moderation" data-kit-button="quiet" className="inline-flex items-center">
          {tx('openPage')}
        </Link>
      </div>
    </div>
  );
}

export default ModerateFeed;
