import { useContext, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AuthContext } from '@/contexts/AuthContext';
import { Button } from '@/components/ui/button';
import { PageSection } from '@/components/app/page-kit/PageKit';
import { SignInButton, TokenLimit } from '@/components/connect/ConnectionControls';
import { PERMISSIONS, useConnector, type Activity, type Connection } from '@/lib/account-connector';
import { formatCount } from '@/lib/format-count';

export interface LinkedAppsPreview { connections: Connection[]; activity: Activity[] }

/** The apps that can use this account: what each may do, its daily limit, what they did, and how to end them. */
export default function LinkedApps({ preview }: { preview?: LinkedAppsPreview }) {
  const { t, i18n } = useTranslation();
  const call = useConnector();
  const signedIn = !!useContext(AuthContext)?.isAuthenticated || !!preview;
  const [connections, setConnections] = useState<Connection[] | null>(preview?.connections ?? null);
  const [activity, setActivity] = useState<Activity[]>(preview?.activity ?? []);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function run(action: () => Promise<void>) {
    if (preview) return;
    setBusy(true); setError('');
    try { await action(); } catch (e) { setError(e instanceof Error ? e.message : t('accountConnect.failed')); } finally { setBusy(false); }
  }
  // Fetched only when the person opens this list.
  const load = () => run(async () => {
    const [linked, done] = await Promise.all([call('connections'), call('activity')]);
    setConnections(linked.connections);
    setActivity(done.activity);
  });
  const disconnect = (id: string) => run(async () => {
    await call('disconnect', { id });
    setConnections(items => items?.filter(item => item.id !== id) ?? null);
  });
  const setLimit = (id: string, daily_tokens: number) => run(async () => {
    await call('limit', { id, daily_tokens });
    setConnections(items => items?.map(item => item.id === id ? { ...item, daily_tokens } : item) ?? null);
  });

  const locale = i18n.language.replace('_', '-');
  const when = (ms: number) => new Date(ms).toLocaleString(locale, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
  const may = (scopes: string[]) => PERMISSIONS.filter(({ scope }) => scopes.includes(scope)).map(({ key, title }) => t(`accountConnect.can${key}`, { defaultValue: title })).join(' · ');
  const apps = connections?.filter(item => item.kind !== 'key');

  return (
    <PageSection id="apps" className="mb-3 scroll-mt-24" aria-labelledby="linked-apps">
      <h2 id="linked-apps" className="text-xl font-semibold">{t('connectGuide.manageTitle', { defaultValue: 'Your linked apps' })}</h2>
      <p className="mt-2 text-sm text-white/70">{t('connectGuide.manageBody', { defaultValue: 'Apps you don\'t use for 30 days are disconnected.' })}</p>
      {!signedIn ? <div className="mt-4"><SignInButton /></div> : !apps ? (
        <Button className="mt-4 min-h-11" variant="outline" loading={busy} onClick={load}>{t('accountConnect.showApps', { defaultValue: 'Show my apps' })}</Button>
      ) : (
        <>
          {!apps.length && <p className="mt-4 text-sm text-white/70">{t('accountConnect.empty')}</p>}
          <ul className="mt-4 divide-y divide-white/10 border-t border-white/10">
            {apps.map(app => (
              <li key={app.id} className="py-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="break-words font-semibold">{app.client_name}</p>
                    <p className="break-all text-[13px] text-white/70">{app.host}</p>
                    {!!app.used_at && <p className="text-[13px] text-white/70">{t('accountConnect.lastUsed', { defaultValue: 'Last used {{when}}', when: when(app.used_at) })}</p>}
                  </div>
                  <Button variant="outline" size="sm" className="min-h-10 shrink-0" disabled={busy} onClick={() => disconnect(app.id)}>{t('accountConnect.disconnect')}</Button>
                </div>
                <p className="mt-2 text-[13px] leading-snug text-white/70">{may(app.scopes)}</p>
                {app.daily_tokens !== undefined && (
                  <div className="mt-3">
                    <TokenLimit value={app.daily_tokens} disabled={busy} onChange={tokens => setLimit(app.id, tokens)} />
                    <p className="mt-1.5 text-[13px] text-white/70">{t('accountConnect.spentToday', { defaultValue: '{{tokens}} Tokens spent today', tokens: formatCount(app.spent_today ?? 0) })}</p>
                  </div>
                )}
              </li>
            ))}
          </ul>
          {activity.length > 0 && (
            <details className="border-t border-white/10 pt-1">
              <summary className="cursor-pointer py-2 text-sm font-semibold">{t('accountConnect.whatTheyDid', { defaultValue: 'What they did' })}</summary>
              <ul className="space-y-2.5 pb-1 pt-1">
                {activity.slice(0, 50).map((row, index) => (
                  <li key={`${row.at}-${index}`} className="text-sm">
                    <p dir="auto" className="break-words">
                      {row.url?.startsWith('https://riftn.com/') ? <a href={row.url} className="underline hover:opacity-80">{row.title}</a> : row.title}
                      {!row.ok && <span className="text-white/70"> · {t('accountConnect.didNotWork', { defaultValue: 'did not work' })}</span>}
                    </p>
                    <p className="text-[13px] text-white/70">{[row.app, row.as && `@${row.as}`, when(row.at)].filter(Boolean).join(' · ')}</p>
                  </li>
                ))}
              </ul>
            </details>
          )}
        </>
      )}
      {error && <p role="alert" className="mt-4 text-sm text-red-300">{error}</p>}
    </PageSection>
  );
}
