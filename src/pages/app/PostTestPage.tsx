/**
 * /app/post/:postId/test: how each cover and title of your own post is doing,
 * and one button to use a version for everyone. Only the creator gets an
 * answer. A winner is only named when the server is sure of it.
 */
import { useState, type ReactNode } from 'react';
import { useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import Check from '@/components/ui/cut-icons/check';
import { LoadFailed } from '@/components/app/LoadFailed';
import { GlowTabs } from '@/components/app/page-kit/GlowTabs';
import { KitButton, PageBody, PageEmpty, PageIsland, PageRowsLoading, PageSection } from '@/components/app/page-kit/PageKit';
import { SEOHead } from '@/components/SEOHead';
import { useAuth } from '@/contexts/AuthContext';
import { getPostTest, pickPostTest, type PostTestResults, type TestPart, type TestVersion } from '@/lib/api/dehub/post-tests';
import { countWord } from '@/lib/count-word';
import { formatCount } from '@/lib/format-count';
import { buildImageUrl } from '@/lib/media-url';
import { shortestSpan, spanText } from '@/lib/short-span';
import { tokenLabel } from '@/lib/token-label';

type Tab = 'covers' | 'titles' | 'first' | 'time';
const LETTERS = ['A', 'B', 'C'];
const share = (part: number, all: number) => (all ? Math.round((part / all) * 100) : 0);

export default function PostTestPage() {
  const { postId = '' } = useParams();
  const { t } = useTranslation();
  const { isAuthenticated, isLoading: signingIn, openLoginModal } = useAuth();
  const queryClient = useQueryClient();
  const [tab, setTab] = useState<Tab | null>(null);
  const [chosen, setChosen] = useState<Partial<Record<Tab, number>>>({});
  const key = ['post-test', postId];
  const { data, isLoading, error, refetch } = useQuery({
    queryKey: key,
    queryFn: () => getPostTest(postId),
    enabled: isAuthenticated && /^\d+$/.test(postId),
    refetchInterval: (query) => (query.state.data && !query.state.data.done ? 60_000 : false),
    retry: false,
  });
  const pick = useMutation({
    mutationFn: ({ part, version }: { part: 'cover' | 'title'; version: number }) => pickPostTest(postId, part, version),
    onSuccess: (next) => {
      queryClient.setQueryData(key, next);
      void queryClient.invalidateQueries({ queryKey: ['nft-info', postId] });
    },
    onError: () => { toast.error(t('postTest.notSaved')); },
  });
  const title = t('postTest.results');

  const tabs: Array<{ id: Tab; label: string }> = data ? [
    ...(data.covers ? [{ id: 'covers' as const, label: t('postTest.covers') }] : []),
    ...(data.titles ? [{ id: 'titles' as const, label: t('postTest.titles') }] : []),
    { id: 'first', label: t('postTest.firstSeconds') },
    { id: 'time', label: t('postTest.time') },
  ] : [];
  const open = tab ?? tabs[0]?.id;
  const part = data && (open === 'covers' ? data.covers : open === 'titles' ? data.titles : null);
  const now = part?.settled && part.settled.by !== 'edited' ? part.settled.version : null;
  const picked = open ? chosen[open] ?? now ?? part?.best ?? null : null;
  const none = !signingIn && (!isAuthenticated || [403, 404].includes((error as { httpStatus?: number } | null)?.httpStatus ?? 0) || !/^\d+$/.test(postId));

  return (
    <main className="text-white">
      <SEOHead title={`${title} | Riftn`} description={t('postTest.switch')} url={`https://riftn.com/app/post/${postId}/test`} noindex />
      <PageIsland
        back
        backFallback={`/app/post/${postId}/info`}
        icon="posts"
        title={<>{title}{data && data.people > 0 && <span className="ms-2 text-sm font-normal text-white/60">{t('network.peopleCount', { count: data.people, n: formatCount(data.people) })}</span>}</>}
      />
      <PageBody measure className="space-y-3">
        {none ? (
          <PageEmpty
            icon="posts"
            title={t('postTest.none')}
            action={!isAuthenticated ? <KitButton onClick={() => openLoginModal({ intent: 'login', path: `/app/post/${postId}/test` })}>{t('createPage.signInCta')}</KitButton> : undefined}
          />
        ) : error && !data ? (
          <LoadFailed icon="posts" onRetry={refetch} />
        ) : isLoading || !data || !open ? (
          <PageSection flush><PageRowsLoading rows={3} picture="h-16 w-24 rounded-lg" className="p-3" /></PageSection>
        ) : (
          <>
            <GlowTabs<Tab> label={title} value={open} onChange={setTab} tabs={tabs} />
            <PageSection flush>
              <div className="divide-y divide-white/10">
                {part ? (
                  <>
                    {part.versions.map((v) => (
                      <VersionRow
                        key={v.version}
                        name={open === 'titles' ? v.text || t('postTest.titleName', { letter: LETTERS[v.version] }) : t('postTest.cover', { letter: LETTERS[v.version] })}
                        picture={<Mark v={v} postId={postId} />}
                        best={part.best === v.version}
                        chosen={picked === v.version}
                        onChoose={() => setChosen((c) => ({ ...c, [open]: v.version }))}
                      >
                        {v.people ? (
                          <>
                            <Bar pct={share(v.watched, v.people)} />
                            <Facts list={[
                              t('postTest.watched', { pct: share(v.watched, v.people) }),
                              v.followers > 0 && countWord(t('settings.socialVerifiedFollowers', { value: formatCount(v.followers) }), v.followers),
                              v.tokens > 0 && `${formatCount(v.tokens)} ${countWord(tokenLabel(), v.tokens)}`,
                            ]} />
                          </>
                        ) : <Facts list={[t('postTest.noViews')]} />}
                      </VersionRow>
                    ))}
                    <Standing data={data} part={part} now={now} name={(letter) => t(open === 'titles' ? 'postTest.titleName' : 'postTest.cover', { letter })} />
                  </>
                ) : open === 'first' ? (
                  <FirstSeconds data={data} postId={postId} />
                ) : (
                  <DayParts data={data} />
                )}
              </div>
            </PageSection>
            {part && picked !== null && picked !== now && (
              <div className="px-3">
                <KitButton
                  className="w-full"
                  disabled={pick.isPending}
                  onClick={() => pick.mutate({ part: open === 'titles' ? 'title' : 'cover', version: picked })}
                >
                  {t(open === 'titles' ? 'postTest.useTitle' : 'postTest.useCover', { letter: LETTERS[picked] })}
                </KitButton>
              </div>
            )}
          </>
        )}
      </PageBody>
    </main>
  );
}

/** The cover with its letter, or the letter alone for a title. */
function Mark({ v, postId }: { v: TestVersion; postId: string }) {
  const letter = LETTERS[v.version];
  if (!v.imageUrl) {
    return <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-xs font-semibold" style={{ background: 'color-mix(in srgb, currentColor 10%, transparent)' }}>{letter}</span>;
  }
  return (
    <span className="relative block h-16 w-24 shrink-0 overflow-hidden rounded-lg bg-white/5">
      <img src={buildImageUrl(postId, v.imageUrl, 480)} alt="" className="h-full w-full object-cover" />
      <span data-keep-white className="absolute bottom-1 left-1 flex h-5 w-5 items-center justify-center rounded text-[11px] font-semibold" style={{ background: 'rgb(0 0 0 / 0.75)', color: '#fff' }}>{letter}</span>
    </span>
  );
}

function VersionRow({ name, picture, best, chosen, onChoose, children }: {
  name: string; picture: ReactNode; best: boolean; chosen: boolean; onChoose: () => void; children: ReactNode;
}) {
  const { t } = useTranslation();
  return (
    <button type="button" aria-pressed={chosen} onClick={onChoose} className="flex w-full items-center gap-3 p-3 text-start [@media(hover:hover)]:hover:bg-white/5">
      {picture}
      <span className="min-w-0 flex-1 space-y-1.5">
        <span className="flex items-center gap-2 text-sm font-medium">
          <span className="line-clamp-2 min-w-0">{name}</span>
          {best && <BestMark label={t('postTest.best')} />}
          {chosen && <Check className="ms-auto h-5 w-5 shrink-0" />}
        </span>
        {children}
      </span>
    </button>
  );
}

function BestMark({ label }: { label: string }) {
  return <span data-mark className="shrink-0 rounded-md border border-current px-1.5 py-0.5 text-[11px] font-semibold leading-none">{label}</span>;
}

function Bar({ pct }: { pct: number }) {
  return (
    <span className="block h-1.5 overflow-hidden rounded-full" style={{ background: 'color-mix(in srgb, currentColor 14%, transparent)' }}>
      <span data-mark className="block h-full rounded-full bg-current" style={{ width: `${pct}%` }} />
    </span>
  );
}

function Facts({ list }: { list: Array<string | false> }) {
  return (
    <span className="flex flex-wrap gap-x-3 text-[13px] tabular-nums text-white/60">
      {list.filter(Boolean).map((fact, i) => <span key={i} className="whitespace-nowrap">{fact}</span>)}
    </span>
  );
}

function Line({ label, value }: { label: string; value?: ReactNode }) {
  return (
    <div className="flex min-h-11 items-center justify-between gap-3 px-3 py-2 text-sm">
      <span>{label}</span>
      {value !== undefined && <span className="text-end tabular-nums text-white/60">{value}</span>}
    </div>
  );
}

/** How sure the numbers are, and what everyone sees or when that is settled. */
function Standing({ data, part, now, name }: { data: PostTestResults; part: TestPart; now: number | null; name: (letter: string) => string }) {
  const { t } = useTranslation();
  const left = data.endsAt ? (new Date(data.endsAt).getTime() - Date.now()) / 1000 : 0;
  return (
    <>
      {part.surePct === null ? <Line label={t('postTest.fewViews')} /> : <Line label={t('postTest.sure')} value={`${part.surePct}%`} />}
      {now !== null ? <Line label={t('postTest.everyoneSees')} value={name(LETTERS[now])} />
        : part.settled ? null
          : !data.startsAt ? <Line label={t('postTest.waiting')} />
            : <Line label={t('postTest.takesOverIn')} value={shortestSpan(Math.max(60, left))} />}
    </>
  );
}

/** The share of plays still going 3, 10 and 30 seconds in, per version. */
function FirstSeconds({ data, postId }: { data: PostTestResults; postId: string }) {
  const { t } = useTranslation();
  const part = data.covers ?? data.titles;
  return (
    <>
      {part?.versions.map((v) => (
        <div key={v.version} className="flex items-center gap-3 p-3">
          <Mark v={v} postId={postId} />
          <div className="min-w-0 flex-1 space-y-1.5">
            <p className="line-clamp-2 text-sm font-medium">{v.text || t('postTest.cover', { letter: LETTERS[v.version] })}</p>
            {v.plays ? (
              <>
                <Bar pct={share(v.still[0] ?? 0, v.plays)} />
                <Facts list={data.marks.map((second, i) => t('postTest.stillAt', { pct: share(v.still[i], v.plays), time: spanText({ second }) }))} />
              </>
            ) : <Facts list={[t('postTest.noViews')]} />}
          </div>
        </div>
      ))}
    </>
  );
}

function DayParts({ data }: { data: PostTestResults }) {
  const { t } = useTranslation();
  const names = [t('postTest.night'), t('postTest.morning'), t('postTest.afternoon'), t('postTest.evening')];
  return (
    <>
      {data.day.parts.filter((p) => p.people > 0).map((p) => (
        <div key={p.part} className="space-y-1.5 p-3">
          <p className="flex items-center gap-2 text-sm font-medium">{names[p.part]}{data.day.best === p.part && <BestMark label={t('postTest.best')} />}</p>
          <Bar pct={share(p.watched, p.people)} />
          <Facts list={[t('postTest.watched', { pct: share(p.watched, p.people) }), t('network.peopleCount', { count: p.people, n: formatCount(p.people) })]} />
        </div>
      ))}
      {data.day.surePct === null ? <Line label={t('postTest.fewViews')} /> : <Line label={t('postTest.sure')} value={`${data.day.surePct}%`} />}
    </>
  );
}
