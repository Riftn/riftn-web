import { useContext, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { AuthContext } from '@/contexts/AuthContext';
import { PageSection } from '@/components/app/page-kit/PageKit';
import { PermissionSwitches, SignInButton, TokenLimit, TokenLimitTitle } from '@/components/connect/ConnectionControls';
import { PERMISSIONS, TOKEN_LIMIT, namedPermissions, paysWithTokens, useConnector, type Connection } from '@/lib/account-connector';
import { MCP_URL } from '@/lib/mcp-url';
import { askConfirm } from '@/lib/ask';
import Copy from '@/components/ui/cut-icons/copy';

/**
 * Personal MCP keys on /connect: for scripts, bots and apps that cannot open a
 * sign-in page. The key is made and stored by the account connector
 * (server/account-mcp-auth.js, route /mcp/oauth/keys), shown once, kept only
 * as a hash, and works on the person's account and the agents they own.
 */
const SCOPES = PERMISSIONS.map(({ scope }) => scope);

interface Made { key: string; name: string }

export interface PersonalKeysPreview { keys: Connection[]; made?: Made; scopes?: string[] }

/** `bare`: inside a row that already carries the name and the panel. */
export default function PersonalKeys({ preview, bare }: { preview?: PersonalKeysPreview; bare?: boolean }) {
  const { t } = useTranslation();
  // The state gallery has no AuthProvider, so read the context directly.
  const walletAddress = useContext(AuthContext)?.walletAddress;
  const panel = <PersonalKeysPanel key={walletAddress || 'signed-out'} preview={preview} />;
  if (bare) return panel;
  return <PageSection className="mb-3" title={t('mcpKeys.title')}>{panel}</PageSection>;
}

function CopyBox({ text, label }: { text: string; label: string }) {
  const { t } = useTranslation();
  const copy = async () => {
    try { await navigator.clipboard.writeText(text); toast.success(t('connectGuide.copied')); }
    catch { toast.error(t('connectGuide.copyFailed')); }
  };
  return (
    <div className="mt-3 flex items-start gap-3 rounded-xl border border-white/10 bg-black/60 p-3">
      <pre className="flex-1 whitespace-pre-wrap break-all font-mono text-xs text-white md:text-sm">{text}</pre>
      <button type="button" data-kit-button="quiet" onClick={copy} className="shrink-0" aria-label={label}>
        <Copy className="h-4 w-4" />{t('connectGuide.copy')}
      </button>
    </div>
  );
}

function PersonalKeysPanel({ preview }: { preview?: PersonalKeysPreview }) {
  const { t, i18n } = useTranslation();
  const auth = useContext(AuthContext);
  const call = useConnector();
  const [name, setName] = useState('');
  const [scopes, setScopes] = useState<string[]>(preview?.scopes ?? ['dehub:read', 'dehub:social']);
  const [limit, setLimit] = useState(TOKEN_LIMIT);
  const [keys, setKeys] = useState<Connection[] | null>(preview?.keys ?? null);
  const [made, setMade] = useState<Made | null>(preview?.made ?? null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const signedIn = !!auth?.isAuthenticated || !!preview;

  async function run(action: () => Promise<void>) {
    if (preview) return;
    setBusy(true); setError('');
    try { await action(); } catch (e) { setError(e instanceof Error ? e.message : t('accountConnect.failed')); } finally { setBusy(false); }
  }
  const load = () => run(async () => {
    const data = await call('connections');
    setKeys((data.connections as Connection[]).filter(item => item.kind === 'key'));
  });
  const create = () => run(async () => {
    const data = await call('keys', { name: name.trim() || t('mcpKeys.namePlaceholder'), scopes, daily_tokens: limit });
    setMade({ key: data.key, name: data.name });
    setName('');
    setKeys(items => [{ id: data.id, client_name: data.name, scopes: data.scopes, expires_at: data.expires_at, kind: 'key', hint: String(data.key).slice(-4), ...(paysWithTokens(data.scopes) ? { daily_tokens: limit, spent_today: 0 } : {}) }, ...(items ?? [])]);
  });
  const remove = (id: string, name: string) => run(async () => {
    if (!(await askConfirm(t('skills.deleteConfirm', { name: name }), { action: t('common.delete'), danger: true }))) return;
    await call('disconnect', { id });
    setKeys(items => (items ?? []).filter(item => item.id !== id));
  });
  const changeLimit = (id: string, daily_tokens: number) => run(async () => {
    await call('limit', { id, daily_tokens });
    setKeys(items => (items ?? []).map(item => item.id === id ? { ...item, daily_tokens } : item));
  });
  const may = (allowed: string[]) => namedPermissions(allowed).map(({ key, title }) => t(`accountConnect.can${key}`, { defaultValue: title })).join(' · ');
  const date = (ms: number) => new Date(ms).toLocaleDateString(i18n.language, { year: 'numeric', month: 'short', day: 'numeric' });

  return (
    <>
      <p className="text-sm text-white/70">{t('mcpKeys.body')}</p>
      {!signedIn ? (
        <div className="mt-4"><SignInButton>{t('mcpKeys.signIn')}</SignInButton></div>
      ) : <>
        {made && (
          <div className="mt-5 border-t border-white/10 pt-4" role="status">
            <p className="font-semibold">{t('mcpKeys.newTitle')}</p>
            <p className="mt-1 text-sm text-white/60">{t('mcpKeys.newBody')}</p>
            <CopyBox text={made.key} label={t('mcpKeys.newTitle')} />
            <p className="mt-4 text-sm text-white/60">{t('mcpKeys.useIt')}</p>
            <CopyBox text={`claude mcp add --transport http riftn ${MCP_URL} --header "Authorization: Bearer ${made.key}"`} label="Claude Code" />
            <CopyBox text={JSON.stringify({ mcpServers: { riftn: { url: MCP_URL, headers: { Authorization: `Bearer ${made.key}` } } } }, null, 2)} label="JSON" />
          </div>
        )}
        <div className="mt-5">
          <label htmlFor="mcp-key-name" className="mb-1.5 block text-sm font-medium">{t('mcpKeys.name')}</label>
          <input id="mcp-key-name" value={name} maxLength={60} onChange={e => setName(e.target.value)} placeholder={t('mcpKeys.namePlaceholder')}
            className="h-10 w-full rounded-xl border border-white/15 bg-black/40 px-3 text-sm text-white placeholder:text-white/40 focus:outline-none focus:ring-2 focus:ring-white/30" />
          <p className="mb-2 mt-4 text-sm font-medium">{t('mcpKeys.permissions')}</p>
          <PermissionSwitches offered={SCOPES} on={scopes} onChange={setScopes} disabled={busy} />
          {paysWithTokens(scopes) && (
            <div className="mt-4">
              <TokenLimitTitle>{t('mcpKeys.limitBody', { defaultValue: 'The most this key can spend in a day. For more, Riftn asks you here.' })}</TokenLimitTitle>
              <TokenLimit value={limit} onChange={setLimit} disabled={busy} />
            </div>
          )}
          <div className="mt-4 flex flex-wrap gap-3">
            <button type="button" data-kit-button="primary" disabled={busy || !scopes.length} onClick={create}>{t('mcpKeys.create')}</button>
            {keys === null && <button type="button" data-kit-button="quiet" disabled={busy} onClick={load}>{t('mcpKeys.show')}</button>}
          </div>
        </div>
        {keys !== null && (
          <div className="mt-6">
            <h3 className="text-base font-semibold">{t('mcpKeys.yours')}</h3>
            {keys.length === 0 ? <p className="mt-2 text-sm text-white/60">{t('mcpKeys.empty')}</p> : (
              <ul className="mt-2 space-y-3">
                {keys.map(key => (
                  <li key={key.id} className="border-t border-white/10 pt-3">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="break-words font-semibold">{key.client_name} <span className="font-mono text-xs font-normal text-white/70">dhk_…{key.hint}</span></p>
                        <p className="text-[13px] text-white/70">{t('mcpKeys.expires', { date: date(key.expires_at) })}</p>
                      </div>
                      <button type="button" data-kit-button="quiet" className="shrink-0" disabled={busy} onClick={() => remove(key.id, key.client_name)}>{t('mcpKeys.delete')}</button>
                    </div>
                    {may(key.scopes) && <p className="mt-1.5 text-[13px] leading-snug text-white/70">{may(key.scopes)}</p>}
                    {key.daily_tokens !== undefined && <div className="mt-3"><TokenLimit value={key.daily_tokens} disabled={busy} onChange={tokens => changeLimit(key.id, tokens)} /></div>}
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
      </>}
      {error && <p role="alert" className="mt-4 text-sm text-red-300">{error}</p>}
    </>
  );
}
