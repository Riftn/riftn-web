import { askConfirm } from '@/lib/ask';
import { useSurfaceDraft } from '@/hooks/use-surface-draft';
import { tokenLabel } from '@/lib/token-label';
/**
 * `/apps/dev` — build a dehub mini app.
 *
 * One page that answers the three questions every other mini app platform
 * makes developers dig for: is my manifest right (a field-by-field check,
 * with Farcaster manifests accepted as they are), what will my link look like
 * in the feed, and does it run (launch any URL — localhost included — in the
 * real host, marked as a developer preview).
 *
 * It also signs the ownership block for you with your dehub wallet, so there
 * is no key or signature format to get wrong.
 */
import { useRef, useState, type ButtonHTMLAttributes, type ReactNode } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { verifyMessage } from 'ethers';
import { AlertTriangle, CheckCircle2, Loader2 } from "lucide-react";
import Blocks from "@/components/ui/cut-icons/apps";
import Copy from "@/components/ui/cut-icons/copy";
import ShieldCheck from "@/components/ui/cut-icons/security";

import Play from "@/components/ui/cut-icons/play";
import Send from "@/components/ui/cut-icons/send";

import { useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { SEOHead } from '@/components/SEOHead';
import { useAuth } from '@/contexts/AuthContext';
import { signEncryptionMessage } from '@/lib/dm-e2ee/signer';
import { ownershipMessage, parseAppUrl } from '@/lib/miniapp/protocol';
import { createDeveloperApp, deleteDeveloperApp, listDeveloperApps, rotateDeveloperSecret, type DeveloperSignInApp } from '@/lib/api/dehub/mastodon-apps';
import { createCloudApp, createDeployKey, deleteCloudApp, getCloudApp, listCloudApps, setCloudSecrets, toCloudSlug, uploadCloudFiles, type CloudAppSummary } from '@/lib/cloud/api';
import { checkManifest, fetchLatestRewards, createNotifyKey, fetchMyApps, fetchAppStats, fetchWebhookDeliveries, submitApp, testWebhook, type ManifestCheck } from '@/lib/miniapp/registry';
import { LoadFailed } from '@/components/app/LoadFailed';
import { KitButton, PageBody, PageIsland, PageRowsLoading, PageSection } from '@/components/app/page-kit/PageKit';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { formatCount } from '@/lib/format-count';

const QUICKSTART = `<script src="https://riftn.com/sdk/miniapp.js"></script>
<script>
  // Hide the splash screen once your first screen is on.
  dehub.ready();

  // Who is using the app (null when signed out).
  const { user } = await dehub.context;

  // Sign in with dehub: a JWT for YOUR server to verify.
  const { token } = await dehub.auth.getToken();

  // Share back into the feed.
  dehub.actions.composePost({ text: 'I just scored 42', embedUrl: location.href });
</script>`;

const VERIFY = `import { createRemoteJWKSet, jwtVerify } from 'jose';

const JWKS = createRemoteJWKSet(
  new URL('https://aigxuutjaqsywioxjefr.supabase.co/functions/v1/miniapp-auth'),
);

const { payload } = await jwtVerify(token, JWKS, {
  issuer: 'https://riftn.com',
  audience: 'app.example.com', // your domain
});
// payload.sub is the user's wallet address`;

const MANIFEST = `// https://app.example.com/.well-known/dehub.json
{
  "version": "1",
  "ownership": { "address": "0x…", "domain": "app.example.com", "signature": "0x…" },
  "app": {
    "name": "Example",
    "homeUrl": "https://app.example.com",
    "iconUrl": "https://app.example.com/icon-1024.png",
    "splashBackgroundColor": "#0B0B0B",
    "subtitle": "One line, 30 characters",
    "description": "What it does, 170 characters at most.",
    "category": "games",
    "tags": ["chess"]
  }
}`;

const PAY = `// In your app. Riftn shows the amount, your app and your wallet;
// the DHB goes straight to the wallet that signed your dehub.json.
const { txHash, receipt } = await dehub.actions.pay({ amount: 50, memo: 'Extra life' });

// On your server: the receipt is a JWT, checked against the same JWKS.
const { payload } = await jwtVerify(receipt, JWKS, {
  issuer: 'https://riftn.com',
  audience: 'app.example.com',
});
// payload.typ === 'payment', payload.amount, payload.token === 'DHB', payload.txHash`;

const NOTIFY = `// In your app: ask once. Only people who add your app can be notified.
await dehub.actions.addApp();

// On your server, with the notify key from "Your apps" above.
await fetch('https://aigxuutjaqsywioxjefr.supabase.co/functions/v1/miniapp-notify', {
  method: 'POST',
  headers: { Authorization: 'Bearer dhmk_…', 'Content-Type': 'application/json' },
  body: JSON.stringify({
    notificationId: 'daily-2026-09-30',   // same id twice in 24h is skipped
    title: 'Your turn',                    // 32 characters
    body: 'The board has moved.',          // 128 characters
    targetUrl: 'https://app.example.com/game/42',
    wallets: ['0x…'],                      // optional; omit for everyone who added you
  }),
});
// Limits per person: one every 30 seconds, ten a day.`;

const EMBED = `<meta name="dehub:miniapp" content='{"version":"1","imageUrl":"https://app.example.com/card-3x2.png","button":{"title":"Play","url":"https://app.example.com/?room=42"}}' />`;

const FIELD = 'rounded-xl border-white/15 bg-zinc-800 text-white placeholder:text-zinc-500';
const BODY = 'text-[13px] leading-relaxed text-zinc-400';
const SMALL = 'text-xs text-zinc-400';
const ROW_HEAD = 'text-[13px] font-semibold text-white';

/** A small button inside a row; `loading` keeps its words and adds the turning mark. */
function Chip({ loading, children, ...props }: ButtonHTMLAttributes<HTMLButtonElement> & { loading?: boolean }) {
  return (
    <button {...props} type="button" data-kit-chip data-size="sm" disabled={props.disabled || loading}>
      {loading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
      {children}
    </button>
  );
}

function CodeBlock({ code }: { code: string }) {
  const { t } = useTranslation();
  return (
    <div className="flex items-start rounded-xl border border-white/10 bg-white/5">
      <pre className="min-w-0 flex-1 overflow-x-auto p-3 text-xs leading-relaxed text-zinc-200">
        <code>{code}</code>
      </pre>
      <button
        type="button"
        onClick={() => {
          void navigator.clipboard?.writeText(code);
          toast.success(t('miniApps.dev.copied'));
        }}
        aria-label={t('miniApps.dev.copy')}
        className="flex h-11 w-11 shrink-0 items-center justify-center text-zinc-300 [@media(hover:hover)]:hover:text-white"
      >
        <Copy className="h-4 w-4" />
      </button>
    </div>
  );
}

function Section({ id, title, children }: { id?: string; title: string; children: ReactNode }) {
  return (
    <PageSection id={id} title={title}>
      <div className="space-y-3">{children}</div>
    </PageSection>
  );
}

function SignInButton() {
  const { t } = useTranslation();
  const { openLoginModal } = useAuth();
  return <KitButton onClick={() => openLoginModal()}>{t('myWeek.signInAction', 'Sign in')}</KitButton>;
}

/** Usage for one app: a 30-day opens chart and a row of headline numbers. */
function StatsPanel({ slug }: { slug: string }) {
  const { t } = useTranslation();
  const { data, isLoading, isFetching, refetch } = useQuery({ queryKey: ['miniapp-stats', slug], queryFn: () => fetchAppStats(slug), staleTime: 60_000 });
  if (isLoading) return <PageRowsLoading rows={2} />;
  if (!data) return <LoadFailed onRetry={refetch} busy={isFetching} />;
  const max = Math.max(1, ...data.daily.map((d) => d.people));
  const tiles: [string, string][] = [
    [t('miniApps.dev.stats.people30'), formatCount(data.people30)],
    [t('miniApps.dev.stats.people7'), formatCount(data.people7)],
    [t('miniApps.dev.stats.added'), formatCount(data.added)],
    [t('miniApps.dev.stats.dhb30'), formatCount(data.dhb30)],
    [t('miniApps.dev.stats.notified30'), formatCount(data.notified30)],
    [t('miniApps.dev.stats.rewards'), formatCount(data.rewardsDhb)],
  ];
  return (
    <div className="space-y-3">
      <div>
        <p className={`mb-2 ${SMALL}`}>{t('miniApps.dev.stats.chartTitle')}</p>
        <div className="flex h-20 items-end gap-[2px]" role="img" aria-label={t('miniApps.dev.stats.chartTitle')}>
          {data.daily.map((d) => (
            <div key={d.day} title={`${new Date(d.day).toLocaleDateString()}: ${d.people}`} className="group flex h-full flex-1 items-end">
              <div
                className="w-full rounded-t-[4px] bg-zinc-200/80 group-hover:bg-white"
                style={{ height: d.people ? `${Math.max(4, (d.people / max) * 100)}%` : '2px', opacity: d.people ? 1 : 0.25 }}
              />
            </div>
          ))}
        </div>
        <div className={`mt-1 flex justify-between ${SMALL}`}>
          <span>{data.daily.length ? new Date(data.daily[0].day).toLocaleDateString() : ''}</span>
          <span>{t('miniApps.dev.stats.peak', { count: max })}</span>
          <span>{data.daily.length ? new Date(data.daily[data.daily.length - 1].day).toLocaleDateString() : ''}</span>
        </div>
      </div>
      <div className="grid grid-cols-3 gap-3">
        {tiles.map(([label, value], i) => (
          <div key={i}>
            <p className="text-sm font-semibold text-white">{value}</p>
            <p className="text-xs leading-tight text-zinc-400">{label}</p>
          </div>
        ))}
      </div>
    </div>
  );
}

/** A developer's own view of the webhooks Riftn sent their app, with a test button. */
function WebhookPanel({ slug }: { slug: string }) {
  const { t } = useTranslation();
  const [testing, setTesting] = useState(false);
  const { data, refetch, isLoadingError, isFetching } = useQuery({ queryKey: ['miniapp-deliveries', slug], queryFn: () => fetchWebhookDeliveries(slug) });
  const test = async () => {
    setTesting(true);
    try {
      const r = await testWebhook(slug);
      if (r.ok) toast.success(t('miniApps.dev.webhook.ok', { status: r.status }));
      else toast.error(t('miniApps.dev.webhook.failed', { reason: r.error ?? String(r.status) }));
      void refetch();
    } catch (error) {
      toast.error((error as Error).message);
    } finally {
      setTesting(false);
    }
  };
  return (
    <div className="space-y-2">
      <div className="flex items-center gap-3">
        <p className={`min-w-0 flex-1 ${SMALL}`}>{t('miniApps.dev.webhook.body')}</p>
        <Chip loading={testing} onClick={() => void test()}>{t('miniApps.dev.webhook.test')}</Chip>
      </div>
      {data && data.length ? (
        <ul className="space-y-1">
          {data.slice(0, 8).map((d, i) => (
            <li key={i} className={`flex items-center gap-2 ${SMALL}`}>
              {d.ok ? <CheckCircle2 className="h-3 w-3 shrink-0 text-emerald-400" /> : <AlertTriangle className="h-3 w-3 shrink-0 text-amber-400" />}
              <span className="font-mono text-zinc-300">{d.event}</span>
              <span className="min-w-0 truncate">{d.status ?? d.error}</span>
              <span className="ml-auto shrink-0">{new Date(d.created_at).toLocaleString()}</span>
            </li>
          ))}
        </ul>
      ) : isLoadingError ? (
        <LoadFailed onRetry={refetch} busy={isFetching} />
      ) : data && (
        <p className={SMALL}>{t('miniApps.dev.webhook.none')}</p>
      )}
    </div>
  );
}

const CLOUD_QUICKSTART = `// index.js: your backend. Files in public/ are your website.
export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === '/api/notes') {
      await env.DB.run('CREATE TABLE IF NOT EXISTS notes (id INTEGER PRIMARY KEY, text TEXT)');
      if (request.method === 'POST') {
        const { text } = await request.json();
        await env.DB.run('INSERT INTO notes (text) VALUES (?)', text);
      }
      return Response.json(await env.DB.query('SELECT * FROM notes ORDER BY id DESC'));
    }
    return new Response('Not found', { status: 404 });
  },
};

// env.DB   your own SQL database: query(), first(), run()
// env.KV   key/value storage: get(), put(), delete(), list()
// env.MY_SECRET   any secret you add below`;

const CLOUD_PY = `# main.py: the same backend in Python
from workers import WorkerEntrypoint, Response

class Default(WorkerEntrypoint):
    async def fetch(self, request):
        await self.env.DB.run("CREATE TABLE IF NOT EXISTS plans (id INTEGER PRIMARY KEY, email TEXT, plan TEXT)")
        rows = await self.env.DB.query("SELECT * FROM plans")
        return Response.json(rows)  # rows are dicts`;

const CLOUD_CI = `# Upload from a terminal or CI with a deploy key
curl -X PUT https://cloud.dhb.gg/v1/apps/my-app/files \\
  -H "Authorization: Bearer rk_my-app_…" \\
  -H "Content-Type: application/json" \\
  -d '{"files":[{"path":"index.js","data":"<base64>"}]}'`;

/** One hosted app: upload a new version, secrets, deploy key, errors, delete. */
function CloudAppRow({ app }: { app: CloudAppSummary }) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const folderRef = useRef<HTMLInputElement>(null);
  const filesRef = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [secretName, setSecretName] = useState('');
  const [secretValue, setSecretValue] = useState('');
  const [deployKey, setDeployKey] = useState<string | null>(null);
  const { data: detail, refetch, isLoadingError, isFetching } = useQuery({ queryKey: ['cloud-app', app.slug], queryFn: () => getCloudApp(app.slug), enabled: open });
  const refresh = () => {
    void queryClient.invalidateQueries({ queryKey: ['cloud-apps'] });
    void refetch();
  };

  const upload = async (list: FileList | null) => {
    if (!list?.length) return;
    setBusy(true);
    try {
      const out = await uploadCloudFiles(app.slug, Array.from(list));
      toast.success(t('miniApps.dev.cloud.uploaded', { version: out.version }));
      refresh();
    } catch (error) {
      toast.error((error as Error).message);
    } finally {
      setBusy(false);
      if (folderRef.current) folderRef.current.value = '';
      if (filesRef.current) filesRef.current.value = '';
    }
  };
  const saveSecret = async () => {
    const name = secretName.trim().toUpperCase();
    if (!name || !secretValue) return;
    setBusy(true);
    try {
      await setCloudSecrets(app.slug, { [name]: secretValue });
      setSecretName('');
      setSecretValue('');
      toast.success(t('miniApps.dev.cloud.secretSaved'));
      refresh();
    } catch (error) {
      toast.error((error as Error).message);
    } finally {
      setBusy(false);
    }
  };
  const removeSecret = async (name: string) => {
    try {
      await setCloudSecrets(app.slug, {}, [name]);
      refresh();
    } catch (error) {
      toast.error((error as Error).message);
    }
  };
  const newKey = async () => {
    try {
      setDeployKey((await createDeployKey(app.slug)).key);
    } catch (error) {
      toast.error((error as Error).message);
    }
  };
  const remove = async () => {
    if (!(await askConfirm(t('miniApps.dev.cloud.deleteConfirm', { name: app.name }), { action: t('common.delete'), danger: true }))) return;
    try {
      await deleteCloudApp(app.slug);
      void queryClient.invalidateQueries({ queryKey: ['cloud-apps'] });
    } catch (error) {
      toast.error((error as Error).message);
    }
  };

  return (
    <div className="space-y-3 py-3">
      <div className="flex items-center gap-3">
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-semibold text-white">{app.name}</p>
          <a href={app.url} target="_blank" rel="noreferrer" className="block truncate text-xs text-zinc-400 underline underline-offset-2">
            {app.url.replace('https://', '')}
          </a>
        </div>
        <span className={`shrink-0 ${SMALL}`}>
          {app.suspended ? t('miniApps.dev.stateSuspended') : app.version ? t('miniApps.dev.cloud.version', { version: app.version }) : t('miniApps.dev.cloud.empty')}
        </span>
      </div>
      <div className="flex flex-wrap gap-2">
        <input
          ref={folderRef}
          type="file"
          multiple
          className="hidden"
          onChange={(e) => void upload(e.target.files)}
          {...({ webkitdirectory: '', directory: '' } as Record<string, string>)}
        />
        <input ref={filesRef} type="file" multiple className="hidden" onChange={(e) => void upload(e.target.files)} />
        <Chip loading={busy} onClick={() => folderRef.current?.click()}>{t('miniApps.dev.cloud.uploadFolder')}</Chip>
        <Chip disabled={busy} onClick={() => filesRef.current?.click()}>{t('miniApps.dev.cloud.uploadFiles')}</Chip>
        <Chip onClick={() => setOpen((v) => !v)} aria-expanded={open}>
          {open ? t('miniApps.dev.cloud.hide') : t('miniApps.dev.cloud.manage')}
        </Chip>
      </div>
      {open && !detail ? (
        isLoadingError ? <LoadFailed onRetry={refetch} busy={isFetching} /> : <PageRowsLoading rows={2} />
      ) : null}
      {open && detail ? (
        <div className="space-y-4 pt-1">
          <div>
            <p className={`mb-1 ${ROW_HEAD}`}>{t('miniApps.dev.cloud.files')}</p>
            {detail.files.length ? (
              <p className={`break-all font-mono leading-relaxed ${SMALL}`}>
                {detail.files.slice(0, 40).join('  ·  ')}
                {detail.files.length > 40 ? '  …' : ''}
              </p>
            ) : (
              <p className={SMALL}>{t('miniApps.dev.cloud.empty')}</p>
            )}
          </div>
          <div className="space-y-2">
            <p className={ROW_HEAD}>{t('miniApps.dev.cloud.secrets')}</p>
            {detail.secrets.map((name) => (
              <div key={name} className="flex items-center gap-2">
                <span className="min-w-0 flex-1 truncate font-mono text-xs text-zinc-300">{name}</span>
                <Chip onClick={() => void removeSecret(name)}>{t('miniApps.dev.cloud.remove')}</Chip>
              </div>
            ))}
            <div className="flex flex-col gap-2 sm:flex-row">
              <Input value={secretName} onChange={(e) => setSecretName(e.target.value)} placeholder="API_KEY" autoComplete="off" name="cloud-secret-name" className={FIELD} />
              <Input value={secretValue} onChange={(e) => setSecretValue(e.target.value)} placeholder={t('miniApps.dev.cloud.secretValue')} type="password" autoComplete="new-password" name="cloud-secret-value" className={FIELD} />
              <KitButton variant="quiet" disabled={busy || !secretName.trim() || !secretValue} onClick={() => void saveSecret()}>
                {t('miniApps.dev.cloud.save')}
              </KitButton>
            </div>
          </div>
          <div className="space-y-2">
            <p className={ROW_HEAD}>{t('miniApps.dev.cloud.deployKey')}</p>
            <p className={SMALL}>{t('miniApps.dev.cloud.deployKeyBody')}</p>
            {deployKey ? <CodeBlock code={deployKey} /> : (
              <Chip onClick={() => void newKey()}>{t('miniApps.dev.cloud.newKey')}</Chip>
            )}
          </div>
          {detail.errors.length ? (
            <div className="space-y-1">
              <p className={ROW_HEAD}>{t('miniApps.dev.cloud.errors')}</p>
              {detail.errors.slice(0, 5).map((e) => (
                <p key={e.at} className="break-words font-mono text-xs text-amber-300">
                  <span className="text-zinc-400">{new Date(e.at).toLocaleString()} </span>
                  {e.message.split('\n')[0]}
                </p>
              ))}
            </div>
          ) : null}
          <button type="button" onClick={() => void remove()} className="text-[13px] font-medium text-red-400">
            {t('miniApps.dev.cloud.delete')}
          </button>
        </div>
      ) : null}
    </div>
  );
}

/** Riftn Cloud: host the whole app (website, backend and database) on Riftn. */
function CloudHosting({ signedIn }: { signedIn: boolean }) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const { data, isLoadingError, isFetching, refetch } = useQuery({ queryKey: ['cloud-apps'], queryFn: listCloudApps, enabled: signedIn });
  const slug = toCloudSlug(name);

  const create = async () => {
    setBusy(true);
    try {
      await createCloudApp(slug, name.trim());
      setName('');
      void queryClient.invalidateQueries({ queryKey: ['cloud-apps'] });
    } catch (err) {
      toast.error((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Section id="cloud" title={t('miniApps.dev.cloud.title')}>
      <p className={BODY}>{t('miniApps.dev.cloud.body')}</p>
      <ul className={`list-disc space-y-1 pl-4 ${BODY}`}>
        <li>{t('miniApps.dev.cloud.ruleCode')}</li>
        <li>{t('miniApps.dev.cloud.rulePublic')}</li>
        <li>{t('miniApps.dev.cloud.ruleFree')}</li>
      </ul>
      {!signedIn ? <SignInButton /> : (
        <>
          {isLoadingError ? <LoadFailed onRetry={refetch} busy={isFetching} /> : null}
          {data?.apps.length ? (
            <div className="divide-y divide-white/10">{data.apps.map((app) => <CloudAppRow key={app.slug} app={app} />)}</div>
          ) : null}
          <form
            className="flex flex-col gap-2 sm:flex-row sm:items-center"
            onSubmit={(e) => {
              e.preventDefault();
              if (slug.length >= 3) void create();
            }}
          >
            <Input
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={t('miniApps.dev.cloud.namePlaceholder')}
              className={FIELD}
            />
            <KitButton type="submit" disabled={busy || slug.length < 3}>
              {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
              {t('miniApps.dev.cloud.create')}
            </KitButton>
          </form>
          {slug.length >= 3 ? <p className={SMALL}>{t('miniApps.dev.cloud.willLive', { url: `${slug}.dhb.gg` })}</p> : null}
        </>
      )}
      <CodeBlock code={CLOUD_QUICKSTART} />
      <CodeBlock code={CLOUD_PY} />
      <CodeBlock code={CLOUD_CI} />
    </Section>
  );
}

/** "Sign in with Riftn" keys for ordinary websites (OAuth, the same server Mastodon apps use). */
function SignInApps({ signedIn }: { signedIn: boolean }) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const [name, setName] = useState('');
  const [website, setWebsite] = useState('');
  const [redirects, setRedirects] = useState('');
  const [busy, setBusy] = useState(false);
  const [secret, setSecret] = useState<{ name: string; clientId: string; clientSecret: string } | null>(null);
  const { data: apps, isLoadingError, isFetching, refetch } = useQuery({ queryKey: ['developer-signin-apps'], queryFn: listDeveloperApps, enabled: signedIn });
  const refresh = () => queryClient.invalidateQueries({ queryKey: ['developer-signin-apps'] });

  const create = async () => {
    setBusy(true);
    try {
      const app = await createDeveloperApp({
        name: name.trim(),
        website: website.trim() || undefined,
        redirectUris: redirects.split(/\s+/).filter(Boolean),
      });
      setSecret({ name: app.name, clientId: app.clientId, clientSecret: app.clientSecret ?? '' });
      setName('');
      setWebsite('');
      setRedirects('');
      void refresh();
    } catch (error) {
      toast.error((error as Error).message);
    } finally {
      setBusy(false);
    }
  };
  const rotate = async (app: DeveloperSignInApp) => {
    if (!(await askConfirm(t('miniApps.dev.signin.rotateConfirm', { name: app.name }), { action: t('miniApps.dev.signin.rotate'), danger: true }))) return;
    try {
      const out = await rotateDeveloperSecret(app.clientId);
      setSecret({ name: app.name, clientId: out.clientId, clientSecret: out.clientSecret });
    } catch (error) {
      toast.error((error as Error).message);
    }
  };
  const remove = async (app: DeveloperSignInApp) => {
    if (!(await askConfirm(t('miniApps.dev.signin.deleteConfirm', { name: app.name }), { action: t('miniApps.dev.signin.delete'), danger: true }))) return;
    try {
      await deleteDeveloperApp(app.clientId);
      if (secret?.clientId === app.clientId) setSecret(null);
      void refresh();
    } catch (error) {
      toast.error((error as Error).message);
    }
  };

  return (
    <Section title={t('miniApps.dev.signin.title')}>
      <p className={BODY}>
        {t('miniApps.dev.signin.body')}{' '}
        <Link to="/docs/auth" className="text-white underline underline-offset-2">{t('miniApps.dev.signin.guide')}</Link>
      </p>
      {!signedIn ? <SignInButton /> : (
        <>
          {isLoadingError ? <LoadFailed onRetry={refetch} busy={isFetching} /> : null}
          {apps?.length ? (
            <div className="divide-y divide-white/10">
              {apps.map((app) => (
                <div key={app.clientId} className="space-y-2 py-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <p className="min-w-0 flex-1 truncate text-sm font-semibold text-white">{app.name}</p>
                      <span className={`shrink-0 ${SMALL}`}>{t('miniApps.dev.signin.users', { count: app.users })}</span>
                    </div>
                    <p className={`truncate font-mono ${SMALL}`}>{app.clientId}</p>
                    <p className={`truncate ${SMALL}`}>{app.redirectUris.join(' · ')}</p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <Chip
                      onClick={() => {
                        void navigator.clipboard?.writeText(app.clientId);
                        toast.success(t('miniApps.dev.copied'));
                      }}
                    >
                      {t('miniApps.dev.signin.copyId')}
                    </Chip>
                    <Chip onClick={() => void rotate(app)}>{t('miniApps.dev.signin.rotate')}</Chip>
                    <Chip onClick={() => void remove(app)}><span className="text-red-400">{t('miniApps.dev.signin.delete')}</span></Chip>
                  </div>
                </div>
              ))}
            </div>
          ) : null}
          {secret ? (
            <div className="space-y-2">
              <p className="text-xs text-amber-300">{t('miniApps.dev.signin.secretOnce', { name: secret.name })}</p>
              <CodeBlock code={`client_id=${secret.clientId}\nclient_secret=${secret.clientSecret}`} />
            </div>
          ) : null}
          <div className="space-y-2">
            <Input value={name} onChange={(e) => setName(e.target.value)} placeholder={t('miniApps.dev.signin.name')} className={FIELD} maxLength={100} />
            <Input value={website} onChange={(e) => setWebsite(e.target.value)} placeholder={t('miniApps.dev.signin.website')} className={FIELD} inputMode="url" />
            <Textarea value={redirects} onChange={(e) => setRedirects(e.target.value)} placeholder={t('miniApps.dev.signin.redirects')} className={`${FIELD} min-h-[72px]`} />
            <KitButton onClick={() => void create()} disabled={busy || !name.trim() || !redirects.trim()}>
              {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
              {t('miniApps.dev.signin.create')}
            </KitButton>
          </div>
        </>
      )}
    </Section>
  );
}

export default function AppsDevPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { walletAddress, connectionSource } = useAuth();
  const [url, setUrl] = useSurfaceDraft("pages/app/AppsDevPage.tsx:url", '');
  const [checking, setChecking] = useState(false);
  const [result, setResult] = useState<ManifestCheck | null>(null);
  const [signing, setSigning] = useState(false);
  const [ownership, setOwnership] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const { data: rewards } = useQuery({ queryKey: ['miniapp-rewards'], queryFn: fetchLatestRewards, staleTime: 5 * 60_000 });
  const [notifyKey, setNotifyKey] = useState<{ slug: string; key: string } | null>(null);
  const [webhookSlug, setWebhookSlug] = useState<string | null>(null);
  const [statsSlug, setStatsSlug] = useState<string | null>(null);
  const makeNotifyKey = async (slug: string) => {
    try {
      setNotifyKey({ slug, key: await createNotifyKey(slug) });
    } catch (error) {
      toast.error((error as Error).message);
    }
  };
  const queryClient = useQueryClient();
  const { data: myApps } = useQuery({
    queryKey: ['miniapp-mine', walletAddress],
    queryFn: fetchMyApps,
    enabled: Boolean(walletAddress),
    staleTime: 30_000,
  });

  const parsed = parseAppUrl(url, { dev: true });
  const isLocal = parsed?.protocol === 'http:';

  const submit = async () => {
    if (!parsed) return;
    setSubmitting(true);
    try {
      const { app, updated } = await submitApp(parsed.toString());
      toast.success(updated ? t('miniApps.dev.submitUpdated') : t('miniApps.dev.submitDone'));
      void queryClient.invalidateQueries({ queryKey: ['miniapp-mine'] });
      navigate(`/apps/${app.slug}`);
    } catch (error) {
      toast.error((error as Error).message);
    } finally {
      setSubmitting(false);
    }
  };

  const check = async () => {
    if (!parsed) return;
    setChecking(true);
    setResult(null);
    try {
      setResult(await checkManifest(parsed.toString()));
    } catch {
      setResult({ ok: false, errors: [], warnings: [], error: t('miniApps.dev.checkFailed') });
    } finally {
      setChecking(false);
    }
  };

  const launch = () => {
    if (!parsed) return;
    const name = result?.manifest?.name;
    const qs = new URLSearchParams({ url: parsed.toString() });
    if (name) qs.set('name', name);
    navigate(`/apps/dev/run?${qs.toString()}`);
  };

  const signOwnership = async () => {
    if (!parsed || !walletAddress) return;
    setSigning(true);
    try {
      const domain = parsed.hostname.toLowerCase();
      const message = ownershipMessage(domain);
      const signature = await signEncryptionMessage(message, walletAddress, connectionSource);
      // The address that actually signed, which for an embedded wallet may be
      // its signing key rather than the address shown on the profile.
      const address = verifyMessage(message, signature).toLowerCase();
      setOwnership(JSON.stringify({ ownership: { address, domain, signature } }, null, 2));
    } catch (error) {
      toast.error((error as Error).message || t('miniApps.dev.signFailed'));
    } finally {
      setSigning(false);
    }
  };

  return (
    <div className="min-h-screen">
      <SEOHead
        title={t('miniApps.dev.seoTitle')}
        description={t('miniApps.dev.seoDescription')}
        url="https://riftn.com/apps/dev"
        image="https://riftn.com/og/apps.jpg"
        jsonLd={{
          '@context': 'https://schema.org',
          '@type': 'TechArticle',
          headline: 'Build a Riftn mini app',
          url: 'https://riftn.com/apps/dev',
        }}
      />

      <PageIsland className="mx-auto max-w-3xl" back backFallback="/apps" icon={<Blocks className="h-7 w-7 shrink-0 text-white" />} title={t('miniApps.dev.title')} />

      <PageBody className="mx-auto max-w-3xl">
        <CloudHosting signedIn={!!walletAddress} />
        <Section title={t('miniApps.dev.checkTitle')}>
          <form
            className="flex flex-col gap-2 sm:flex-row"
            onSubmit={(e) => {
              e.preventDefault();
              if (isLocal) launch();
              else void check();
            }}
          >
            <Input
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              placeholder="https://app.example.com"
              inputMode="url"
              autoCapitalize="off"
              autoCorrect="off"
              spellCheck={false}
              className={`font-mono ${FIELD}`}
            />
            <div className="flex gap-2">
              {!isLocal ? (
                <KitButton type="submit" disabled={!parsed || checking}>
                  {checking ? <Loader2 className="h-4 w-4 animate-spin" /> : <ShieldCheck className="h-4 w-4" />}
                  {t('miniApps.dev.check')}
                </KitButton>
              ) : null}
              <KitButton variant="quiet" onClick={launch} disabled={!parsed}>
                <Play className="h-4 w-4" /> {t('miniApps.dev.launch')}
              </KitButton>
            </div>
          </form>
          {url && !parsed ? <p className="text-xs text-amber-400">{t('miniApps.dev.badUrl')}</p> : null}
          {isLocal ? <p className={SMALL}>{t('miniApps.dev.localNote')}</p> : null}

          {result ? (
            <div className="space-y-3">
              {result.error ? <p className="text-sm text-amber-400">{result.error}</p> : null}
              {!result.error ? (
                <p className={`flex items-center gap-1.5 text-sm font-medium ${result.ok ? 'text-emerald-400' : 'text-amber-400'}`}>
                  {result.ok ? <CheckCircle2 className="h-4 w-4" /> : <AlertTriangle className="h-4 w-4" />}
                  {result.ok ? t('miniApps.dev.passed') : t('miniApps.dev.failed', { count: result.errors.length })}
                  {result.source === 'farcaster' ? (
                    <span className={`ml-1 font-normal ${SMALL}`}>{t('miniApps.dev.farcasterImport')}</span>
                  ) : null}
                </p>
              ) : null}
              {[...result.errors.map((p) => ({ ...p, level: 'error' })), ...result.warnings.map((p) => ({ ...p, level: 'warning' }))].map(
                (p, i) => (
                  <div key={i} className="flex gap-2 text-xs">
                    <span className={`shrink-0 font-mono ${p.level === 'error' ? 'text-amber-400' : 'text-zinc-400'}`}>{p.field}</span>
                    <span className="text-zinc-300">{p.message}</span>
                  </div>
                ),
              )}
              {result.embed?.imageUrl ? (
                <div>
                  <p className={`mb-2 ${SMALL}`}>{t('miniApps.dev.cardPreview')}</p>
                  <div className="max-w-sm overflow-hidden rounded-xl ring-1 ring-white/10">
                    <img src={result.embed.imageUrl} alt="" className="aspect-[3/2] w-full object-cover" />
                    <div className="bg-zinc-900 p-2">
                      <div className="rounded-lg bg-white py-1.5 text-center text-xs font-semibold text-black">
                        {result.embed.buttonTitle || t('miniApps.dev.open')}
                      </div>
                    </div>
                  </div>
                </div>
              ) : null}
              {result.ok && parsed && !isLocal ? (
                <div className="space-y-2 border-t border-white/10 pt-3">
                  <p className={BODY}>{t('miniApps.dev.submitBody')}</p>
                  {walletAddress ? (
                    <KitButton onClick={() => void submit()} disabled={submitting}>
                      {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
                      {t('miniApps.dev.submit')}
                    </KitButton>
                  ) : <SignInButton />}
                </div>
              ) : null}
            </div>
          ) : null}
        </Section>

        {myApps && myApps.length > 0 ? (
          <Section title={t('miniApps.dev.yourAppsTitle')}>
            <div className="divide-y divide-white/10">
              {myApps.map((app) => (
                <div key={app.slug} className="space-y-3 py-3">
                  <Link to={`/apps/${app.slug}`} className="flex items-center gap-3">
                    {app.icon_url ? (
                      <img src={app.icon_url} alt="" className="h-10 w-10 shrink-0 rounded-lg object-cover" />
                    ) : (
                      <div className="h-10 w-10 shrink-0 rounded-lg bg-zinc-800" />
                    )}
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold text-white">{app.name}</p>
                      <p className={`truncate ${SMALL}`}>
                        {app.status === 'suspended'
                          ? t('miniApps.dev.stateSuspended')
                          : app.tier === 'unlisted'
                            ? app.review_state === 'rejected'
                              ? t('miniApps.dev.stateRejected')
                              : t('miniApps.dev.stateUnlisted')
                            : t('miniApps.dev.stateListed')}
                        {app.review_note ? ` · ${app.review_note}` : ''}
                      </p>
                    </div>
                  </Link>
                  <div className="flex flex-wrap gap-2">
                    <Chip
                      onClick={() => {
                        void navigator.clipboard?.writeText(`https://riftn.com/apps/${app.slug}`);
                        toast.success(t('miniApps.dev.copied'));
                      }}
                    >
                      {t('miniApps.dev.copyLink')}
                    </Chip>
                    {app.owner_wallet ? <Chip onClick={() => void makeNotifyKey(app.slug)}>{t('miniApps.dev.notifyKey')}</Chip> : null}
                    <Chip aria-pressed={statsSlug === app.slug} onClick={() => setStatsSlug(statsSlug === app.slug ? null : app.slug)}>
                      {t('miniApps.dev.stats.button')}
                    </Chip>
                    <Chip aria-pressed={webhookSlug === app.slug} onClick={() => setWebhookSlug(webhookSlug === app.slug ? null : app.slug)}>
                      {t('miniApps.dev.webhook.button')}
                    </Chip>
                  </div>
                  {notifyKey?.slug === app.slug ? (
                    <div className="space-y-2">
                      <p className="text-xs text-amber-300">{t('miniApps.dev.notifyKeyOnce', { name: notifyKey.slug })}</p>
                      <CodeBlock code={notifyKey.key} />
                    </div>
                  ) : null}
                  {statsSlug === app.slug ? <StatsPanel slug={app.slug} /> : null}
                  {webhookSlug === app.slug ? <WebhookPanel slug={app.slug} /> : null}
                </div>
              ))}
            </div>
          </Section>
        ) : null}

        <SignInApps signedIn={!!walletAddress} />

        <Section title={t('miniApps.dev.ownershipTitle')}>
          <p className={BODY}>{t('miniApps.dev.ownershipBody')}</p>
          {!walletAddress ? <SignInButton /> : parsed && !isLocal ? (
            <KitButton variant="quiet" onClick={() => void signOwnership()} disabled={signing}>
              {signing ? <Loader2 className="h-4 w-4 animate-spin" /> : <ShieldCheck className="h-4 w-4" />}
              {t('miniApps.dev.signFor', { domain: parsed.hostname })}
            </KitButton>
          ) : (
            <p className="text-[13px] font-medium text-white">{t('miniApps.dev.signNeedsUrl')}</p>
          )}
          {ownership ? <CodeBlock code={ownership} /> : null}
        </Section>

        <Section title={t('miniApps.dev.quickstartTitle')}>
          <p className={BODY}>{t('miniApps.dev.quickstartBody')}</p>
          <CodeBlock code={QUICKSTART} />
        </Section>

        <Section title={t('miniApps.dev.manifestTitle')}>
          <p className={BODY}>{t('miniApps.dev.manifestBody')}</p>
          <CodeBlock code={MANIFEST} />
        </Section>

        <Section title={t('miniApps.dev.embedTitle')}>
          <p className={BODY}>{t('miniApps.dev.embedBody')}</p>
          <CodeBlock code={EMBED} />
        </Section>

        <Section title={t('miniApps.dev.verifyTitle')}>
          <p className={BODY}>{t('miniApps.dev.verifyBody')}</p>
          <CodeBlock code={VERIFY} />
        </Section>

        <Section title={t('miniApps.dev.rankTitle')}>
          <p className={BODY}>{t('miniApps.dev.rankBody')}</p>
          <p className={BODY}>
            {t('miniApps.dev.rewardsBody', { pool: (rewards?.monthlyPool ?? 0).toLocaleString() })}
          </p>
          {rewards?.weekStart && rewards.rows.length > 0 ? (
            <div className="space-y-1">
              <p className={ROW_HEAD}>{t('miniApps.dev.rewardsWeek', { date: rewards.weekStart })}</p>
              {rewards.rows.map((row) => (
                <div key={row.app_id} className="flex items-center gap-2 text-xs">
                  <span className="min-w-0 flex-1 truncate text-white">{row.miniapp_apps?.name ?? row.app_id}</span>
                  <span className="tabular-nums text-zinc-400">{(Number(row.share) * 100).toFixed(1)}%</span>
                  <span className="w-28 text-right tabular-nums text-white">{Number(row.amount_dhb).toLocaleString()} {tokenLabel()}</span>
                  <span className={row.paid_at ? 'w-16 text-right text-emerald-400' : 'w-16 text-right text-zinc-400'}>
                    {row.paid_at ? t('miniApps.dev.rewardPaid') : t('miniApps.dev.rewardPending')}
                  </span>
                </div>
              ))}
            </div>
          ) : (
            <p className={BODY}>{t('miniApps.dev.rewardsNone')}</p>
          )}
        </Section>

        <Section title={t('miniApps.dev.payTitle')}>
          <p className={BODY}>{t('miniApps.dev.payBody')}</p>
          <CodeBlock code={PAY} />
        </Section>

        <Section title={t('miniApps.dev.notifyTitle')}>
          <p className={BODY}>{t('miniApps.dev.notifyBody')}</p>
          <CodeBlock code={NOTIFY} />
        </Section>
      </PageBody>
    </div>
  );
}
