import { useContext, useEffect, useRef, useState, type Dispatch, type SetStateAction } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useAuth } from '@/contexts/AuthContext';
import { useAuthPrompt } from '@/components/app/AuthPrompt';
import { Button } from '@/components/ui/button';
import { Image as ImageIcon, Play, FileText } from 'lucide-react';
import { Checkbox } from '@/components/ui/checkbox';
import { PageIsland } from '@/components/app/page-kit/PageKit';
import { BringTabs } from './BringTabs';
import { SEOHead } from '@/components/SEOHead';
import { CachedPageActiveContext } from '@/contexts/CachedPageActiveContext';
import { connectDesoIdentity } from '@/lib/deso-identity';
import {
  activeDesoMigration, cancelDesoMigration, connectDeso, previewDeso, resumeDesoMigration,
  startDesoMigration, type DesoBatch, type DesoPreviewPost,
} from '@/lib/api/dehub/deso-migration';

const LIMIT = 2000;
const eligible = (post: DesoPreviewPost) => !post.reason && !post.alreadyImported;

export function DesoMigrationPanel() {
  const { user, isAuthenticated } = useAuth();
  return <DesoMigrationContent key={user?.address || 'guest'} authenticated={isAuthenticated} />;
}
function DesoMigrationContent({ authenticated }: { authenticated: boolean }) {
  const { t } = useTranslation();
  const pageActive = useContext(CachedPageActiveContext);
  const navigate = useNavigate();
  const { requireAuth } = useAuthPrompt();
  const [session, setSession] = useState<{ sessionId: string; username: string } | null>(null);
  const [posts, setPosts] = useState<DesoPreviewPost[]>([]);
  const [cursor, setCursor] = useState<string | null>(null);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [mature, setMature] = useState<Set<string>>(new Set());
  const [confirmed, setConfirmed] = useState(false);
  const [visibleLimit, setVisibleLimit] = useState(100);
  const [batch, setBatch] = useState<DesoBatch | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  const alive = useRef(true);
  const abort = useRef<AbortController | null>(null);
  const loading = useRef(false);
  const activeRef = useRef(pageActive);
  activeRef.current = pageActive;

  useEffect(() => {
    alive.current = true;
    return () => { alive.current = false; abort.current?.abort(); };
  }, []);
  useEffect(() => {
    if (!authenticated) return;
    void activeDesoMigration().then(result => { if (alive.current && !loading.current) setBatch(result); }).catch(() => undefined);
  }, [authenticated]);
  useEffect(() => {
    if (!pageActive || !authenticated || !batch || batch.state === 'complete') return;
    let pending = false;
    const poll = window.setInterval(async () => {
      if (pending) return;
      pending = true;
      try {
        const latest = await activeDesoMigration();
        if (alive.current) setBatch(latest);
      } catch { /* Keep last confirmed progress; Resume can retry. */ }
      finally { pending = false; }
    }, 5000);
    return () => window.clearInterval(poll);
  }, [pageActive, authenticated, batch?.batchId, batch?.state]);
  useEffect(() => { if (!pageActive) abort.current?.abort(); }, [pageActive]);

  async function fetchPage(sessionId: string, next?: string) {
    const page = await previewDeso(sessionId, next);
    if (!alive.current) return;
    setPosts(current => {
      const byHash = new Map(current.map(post => [post.hash, post]));
      for (const post of page.posts) byHash.set(post.hash, post);
      return [...byHash.values()];
    });
    setCursor(page.nextCursor);
  }

  async function connect() {
    // The popup is opened in the actual user gesture, never after a network wait.
    if (!authenticated) { requireAuth(); return; }
    if (loading.current) return;
    loading.current = true; setBusy(true); setError(false);
    abort.current = new AbortController();
    try {
      const identity = await connectDesoIdentity(abort.current.signal);
      const verified = await connectDeso(identity.publicKey, identity.jwt);
      if (!alive.current) return;
      setSession(verified); setConfirmed(false);
      if (session?.username !== verified.username) { setPosts([]); setSelected(new Set()); setMature(new Set()); setVisibleLimit(100); }
      await fetchPage(verified.sessionId);
    } catch { if (alive.current) setError(true); }
    finally { loading.current = false; if (alive.current) setBusy(false); }
  }

  async function loadMore(all = false) {
    if (!session || !cursor || loading.current) return;
    loading.current = true; setBusy(true); setError(false);
    try {
      let next: string | null = cursor;
      let total = posts.filter(eligible).length;
      const seen = new Set<string>();
      do {
        if (!next || seen.has(next)) break;
        seen.add(next);
        const page = await previewDeso(session.sessionId, next);
        if (!alive.current || !activeRef.current) return;
        setPosts(current => {
          const byHash = new Map(current.map(post => [post.hash, post]));
          for (const post of page.posts) byHash.set(post.hash, post);
          return [...byHash.values()];
        });
        total += page.posts.filter(eligible).length;
        next = page.nextCursor;
        setCursor(next);
        // Bounded per action even if the source emits empty pages.
      } while (all && next && total < LIMIT && seen.size < 100);
    } catch { if (alive.current) setError(true); }
    finally { loading.current = false; if (alive.current) setBusy(false); }
  }

  async function start() {
    if (!session || !confirmed || !selected.size || selected.size > LIMIT || loading.current) return;
    const items = posts.filter(post => eligible(post) && selected.has(post.hash))
      .sort((a, b) => a.originalDate.localeCompare(b.originalDate))
      .map(post => ({ hash: post.hash, digest: post.digest, mature: mature.has(post.hash) }));
    if (!items.length) return;
    loading.current = true; setBusy(true); setError(false);
    try {
      const next = await startDesoMigration(session.sessionId, items);
      if (alive.current) { setBatch(next); setConfirmed(false); }
    } catch { if (alive.current) setError(true); }
    finally { loading.current = false; if (alive.current) setBusy(false); }
  }

  const toggle = (setter: Dispatch<SetStateAction<Set<string>>>, hash: string, checked: boolean) => {
    setter(current => {
      const next = new Set(current);
      if (checked && next.size < LIMIT) next.add(hash);
      else if (!checked) next.delete(hash);
      return next;
    });
  };
  const errorLabel = (reason?: string) => {
    switch (reason) {
      case 'notOriginal': return t('migrate.deso.originalOnly', 'Replies, reposts and NFTs are not copied.');
      case 'textLimit': return t('migrate.deso.textLimit', 'Exceeds your post text limit.');
      case 'changedOnDeso': return t('migrate.deso.changed', 'Changed on DeSo; preview it again.');
      case 'cancelled': return t('migrate.deso.cancelled', 'Cancelled');
      case 'alreadyImported': return t('migrate.deso.imported', 'Already imported');
      default: return t('migrate.deso.unavailable', 'Unavailable or unsupported');
    }
  };

  return <>
    <SEOHead title={t('migrate.deso.title', 'Migrate from DeSo')} description={t('migrate.deso.intro', 'Bring your public DeSo posts to Riftn.')} url="https://riftn.com/migrate-youtube" noindex />
    <PageIsland backFallback="/app" title={t('bringContent.title', 'Bring your content')} tabs={<BringTabs value="all" />} />
    <div className="px-3 sm:px-4 pb-8 flex flex-col gap-3 max-w-full">
      <Button className="self-start" variant="outline" type="button" onClick={() => navigate('/app/migrate-youtube', { replace: true })}>{t('migrate.deso.other', 'Other platforms')}</Button>
      <div className={batch ? "grid gap-3" : "grid gap-3 lg:grid-cols-[minmax(0,1fr)_300px]"}>
      <div className="min-w-0 flex flex-col gap-3">
      <section className="rounded-2xl bg-card border border-border p-4 flex flex-col gap-3">
        <h1 className="font-semibold text-lg">{t('migrate.deso.title', 'Migrate from DeSo')}</h1>
        <p className="text-sm text-muted-foreground">{t('migrate.deso.intro', 'Bring your public DeSo posts to Riftn.')}</p>
        <p className="text-sm">{t('migrate.deso.rules', 'Connect your DeSo account, review your posts, then select what to publish. Originals stay on DeSo; private messages, followers, coins and NFTs are not transferred.')}</p>
        <p className="text-xs text-muted-foreground">{t('migrate.deso.safe', 'No seed phrase, spending permission or migration fee. Media stays on DeSo. Riftn keeps the original date and link, without new-post notifications.')}</p>
        {!batch && <Button type="button" className="self-start" disabled={busy} onClick={() => void connect()}>{session ? t('migrate.deso.reconnect', 'Reconnect DeSo') : t('migrate.deso.connect', 'Connect DeSo')}</Button>}
        {session && !batch && <span className="text-sm font-medium">@{session.username}</span>}
        {busy && <p role="status" className="text-sm">{t('migrate.deso.working', 'Working…')}</p>}
        {error && <p role="alert" className="text-sm text-destructive">{t('migrate.deso.error', 'Could not finish this step. Check your connection and try again.')}</p>}
      </section>
      {batch ? <section className="rounded-2xl border border-border bg-card p-4 flex flex-col gap-3">
        <h2 className="font-semibold">{t('migrate.deso.progress', 'Migration progress')} · @{batch.username}</h2>
        <p role="status">{batch.items.filter(item => item.status !== 'pending').length} / {batch.items.length}</p>
        <progress className="w-full" value={batch.items.filter(item => item.status !== 'pending').length} max={batch.items.length || 1} />
        {batch.state !== 'complete' ? <>
          <p className="text-sm text-muted-foreground">{t('migrate.deso.background', 'You can leave this page. The background import continues without copying photos or videos.')}</p>
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" disabled={busy} onClick={async () => { setBusy(true); setError(false); try { setBatch(await resumeDesoMigration()); } catch { setError(true); } finally { setBusy(false); } }}>{t('migrate.deso.resume', 'Resume import')}</Button>
            <Button variant="outline" disabled={busy || batch.cancelRequested} onClick={async () => { setBusy(true); setError(false); try { setBatch(await cancelDesoMigration()); } catch { setError(true); } finally { setBusy(false); } }}>{t('migrate.deso.stop', 'Stop remaining posts')}</Button>
          </div>
          {batch.cancelRequested && <p className="text-xs">{t('migrate.deso.stopping', 'Stopping. A post already publishing may finish.')}</p>}
        </> : <Button onClick={() => { setBatch(null); setSession(null); setPosts([]); setCursor(null); setSelected(new Set()); setMature(new Set()); }}>{t('migrate.deso.more', 'Import more posts')}</Button>}
        <ul className="max-h-80 overflow-y-auto divide-y divide-border text-sm">
          {batch.items.map(item => <li className="py-2 flex gap-2 items-center justify-between" key={item.hash}>
            <a className="underline min-w-0 truncate" href={'https://diamondapp.com/posts/' + item.hash} target="_blank" rel="noopener noreferrer">{item.hash.slice(0, 12)}</a>
            <span>{item.status === 'imported' ? t('migrate.deso.done', 'Imported') : item.status === 'pending' ? t('migrate.deso.pending', 'Pending') : errorLabel(item.reason)}</span>
            {item.tokenId ? <a className="underline" href={'/app/post/' + item.tokenId}>{t('migrate.deso.view', 'View post')}</a> : null}
          </li>)}
        </ul>
      </section> : session && <section className="rounded-2xl border border-border bg-card p-4 flex flex-col gap-3">
        <h2 className="font-semibold">{t('migrate.deso.review', 'Review your posts')}</h2>
        <p className="text-sm text-muted-foreground">{selected.size} / {LIMIT} · {posts.length} {t('migrate.deso.loaded', 'loaded')}</p>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" disabled={busy} onClick={() => setSelected(new Set(posts.filter(eligible).slice(0, LIMIT).map(post => post.hash)))}>{t('migrate.deso.select', 'Select eligible posts')}</Button>
          <Button variant="outline" disabled={busy} onClick={() => setSelected(new Set())}>{t('migrate.deso.clear', 'Clear selection')}</Button>
        </div>
        <ul className="max-h-[60vh] overflow-y-auto divide-y divide-border">
          {posts.slice(0, visibleLimit).map(post => <li key={post.hash} className="py-3 flex flex-col gap-2">
            <label className="flex items-start gap-2">
              <Checkbox checked={selected.has(post.hash)} disabled={busy || !eligible(post)} onCheckedChange={v => toggle(setSelected, post.hash, v === true)} />
              <span className="shrink-0 flex items-center justify-center bg-muted rounded-lg w-12 h-12">{post.kind === 'images' ? <ImageIcon className="w-5 h-5" /> : post.kind === 'video' ? <Play className="w-5 h-5" /> : <FileText className="w-5 h-5" />}</span>
              <span className="min-w-0 flex-1 flex flex-col gap-1">
                <span className="text-sm whitespace-pre-wrap break-words">{post.caption.replace(/\n\nOriginally posted on DeSo on \d{4}-\d{2}-\d{2}: https:\/\/diamondapp\.com\/posts\/[a-f0-9]{64}$/, '')}</span>
                <span className="text-xs text-muted-foreground">{post.originalDate.slice(0,10)}</span>
              </span>
            </label>
            <a href={post.sourceUrl} target="_blank" rel="noopener noreferrer" className="text-xs underline self-start">{t('migrate.deso.original', 'Original DeSo post')}</a>
            {eligible(post) ? <>
              {post.images.length > 0 && <span className="text-xs text-muted-foreground">{post.images.length} {t('migrate.deso.images', 'attached images')} · {t('migrate.deso.hosted', 'Hosted on DeSo')}</span>}
              {post.video && <span className="text-xs text-muted-foreground">{t('migrate.deso.video', 'Attached video')} · {t('migrate.deso.hosted', 'Hosted on DeSo')}</span>}
              {post.sourceLinkOnly && <span className="text-xs text-muted-foreground">{t('migrate.deso.linkOnly', 'Some media is available only on the source post.')}</span>}
              <label className="flex items-center gap-2 text-sm"><Checkbox checked={mature.has(post.hash)} disabled={busy} onCheckedChange={v => toggle(setMature, post.hash, v === true)} />{t('migrate.deso.mature', 'Mature content')}</label>
            </> : <p className="text-sm text-muted-foreground">{post.alreadyImported ? t('migrate.deso.imported', 'Already imported') : errorLabel(post.reason)}</p>}
          </li>)}
        </ul>
        {posts.length > visibleLimit && <Button variant="outline" onClick={() => setVisibleLimit(value => value + 100)}>{t('migrate.deso.showMore', 'Show more previews')}</Button>}
        {cursor && <div className="flex flex-wrap gap-2">
          <Button variant="outline" disabled={busy} onClick={() => void loadMore()}>{t('migrate.deso.load', 'Load more')}</Button>
          <Button variant="outline" disabled={busy} onClick={() => void loadMore(true)}>{t('migrate.deso.loadAll', 'Load up to 2,000 posts')}</Button>
        </div>}
      </section>}
      </div>
      {!batch && <aside className="flex flex-col gap-3">
        <section className="rounded-2xl bg-card border border-border p-4 flex flex-col gap-3">
          <h2 className="font-semibold text-lg">{t('migrate.deso.summary', 'Your migration')}</h2>
          <div className="flex items-baseline gap-2"><span className="text-3xl font-semibold">{selected.size}</span><span className="text-sm text-muted-foreground">{t('migrate.deso.selected', 'posts selected')}</span></div>
          <div className="flex items-center justify-between gap-2"><span className="text-sm text-muted-foreground">{t('migrate.deso.duplicateStorage', 'Duplicate media storage')}</span><span className="font-semibold">0 B</span></div>
          <div className="flex items-center justify-between gap-2"><span className="text-sm text-muted-foreground">{t('migrate.deso.fee', 'Migration fee')}</span><span className="font-semibold">{t('migrate.deso.none', 'None')}</span></div>
          <div className="flex items-center justify-between gap-2"><span className="text-sm text-muted-foreground">{t('migrate.deso.spending', 'Wallet spending access')}</span><span className="font-semibold">{t('migrate.deso.none', 'None')}</span></div>
          <p className="text-sm text-muted-foreground">{t('migrate.deso.remoteNotice', 'Remote media plays from its original host. If it disappears, the source link remains.')}</p>
        </section>
        {session && <section className="rounded-2xl bg-card border border-border p-4 flex flex-col gap-3">
          <h2 className="font-semibold text-lg">{t('migrate.deso.ready', 'Ready to import?')}</h2>
          <label className="flex gap-2 items-start text-sm"><Checkbox checked={confirmed} disabled={busy} onCheckedChange={v => setConfirmed(v === true)} />
            {t('migrate.deso.consent', 'I own these posts and media, have reviewed the selected content, and want to publish them on my Riftn profile.')}</label>
          <Button type="button" className="w-full min-h-11" disabled={busy || !confirmed || !selected.size} onClick={() => void start()}>{t('migrate.deso.publish', 'Import selected posts')} ({selected.size})</Button>
        </section>}
      </aside>}
      </div>
    </div>
  </>;
}
