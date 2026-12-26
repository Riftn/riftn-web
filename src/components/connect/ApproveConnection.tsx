import { useContext, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { AuthContext } from '@/contexts/AuthContext';
import { Button } from '@/components/ui/button';
import { KitButton, PageSection } from '@/components/app/page-kit/PageKit';
import { PermissionSwitches, SignedInAs, SignInButton, TokenLimit } from '@/components/connect/ConnectionControls';
import { cn } from '@/lib/utils';
import { TOKEN_LIMIT, callbackOrigin, paysWithTokens, useConnector, type ConnectionRequest } from '@/lib/account-connector';

/** An app asked to use the person's account: who it is, what it may do, yes or no. */
export default function ApproveConnection({ requestId, preview }: { requestId: string; preview?: ConnectionRequest }) {
  const { t } = useTranslation();
  const call = useConnector();
  const signedIn = !!useContext(AuthContext)?.isAuthenticated || !!preview;
  const [request, setRequest] = useState<ConnectionRequest | null>(preview ?? null);
  const [on, setOn] = useState<string[]>(preview?.suggested ?? []);
  const [limit, setLimit] = useState(preview?.token_limit ?? TOKEN_LIMIT);
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState<'' | 'yes' | 'no'>('');
  const [error, setError] = useState('');
  const [expired, setExpired] = useState('');

  useEffect(() => {
    if (preview) return;
    let active = true;
    fetch(`/mcp/oauth/request?id=${encodeURIComponent(requestId)}`).then(async response => {
      const data = await response.json();
      if (!response.ok) throw new Error(data.error_description || t('accountConnect.failed'));
      if (!active) return;
      setRequest(data);
      setOn(data.suggested ?? data.scopes);
      setLimit(data.token_limit ?? TOKEN_LIMIT);
    }).catch(e => { if (active) setExpired(e.message); });
    return () => { active = false; };
  }, [preview, requestId, t]);

  async function decide(approve: boolean) {
    if (preview || !request) return;
    setBusy(true); setError('');
    try {
      const { redirect } = await call('approve', { request_id: requestId, approve, scopes: on, daily_tokens: limit });
      if (callbackOrigin(redirect) !== request.callback_origin) throw new Error(t('accountConnect.failed'));
      setSent(approve ? 'yes' : 'no');
      window.location.assign(redirect);
    } catch (e) { setError(e instanceof Error ? e.message : t('accountConnect.failed')); }
    finally { setBusy(false); }
  }

  if (expired) return (
    <PageSection className="mx-auto w-full max-w-lg">
      <h1 className="text-2xl font-semibold">{t('accountConnect.expiredTitle', { defaultValue: 'This request has run out' })}</h1>
      <p role="alert" className="mt-2 text-sm text-white/70">{expired}</p>
      <Button asChild variant="outline" className="mt-4 min-h-11"><Link to="/connect">{t('accountConnect.startAgain', { defaultValue: 'Start again' })}</Link></Button>
    </PageSection>
  );
  if (!request) return (
    <PageSection className="mx-auto w-full max-w-lg">
      <p role="status" className="text-sm text-white/70">{t('accountConnect.loadingRequest', { defaultValue: 'Checking the connection request…' })}</p>
    </PageSection>
  );

  const app = request.client_name, host = request.client_host || request.callback_origin.replace(/^https:\/\//, '');
  if (sent) return (
    <PageSection className="mx-auto w-full max-w-lg">
      <h1 className="text-2xl font-semibold">{sent === 'yes' ? t('accountConnect.connected', { defaultValue: 'Connected' }) : t('accountConnect.notConnected', { defaultValue: 'Not connected' })}</h1>
      <p role="status" className="mt-2 text-sm text-white/70">{t('accountConnect.goBack', { defaultValue: 'Go back to {{app}}. You can close this page.', app })}</p>
    </PageSection>
  );

  return (
    <PageSection data-one-task className="mx-auto w-full max-w-lg" aria-labelledby="connection-approval">
      <h1 id="connection-approval" className="break-words text-2xl font-semibold leading-tight">
        {t('accountConnect.wantsAccess', { defaultValue: '{{app}} wants to use your Riftn account', app })}
      </h1>
      <p className={cn('mt-2 text-sm', request.trusted ? 'text-white/70' : 'font-semibold')}>
        {request.on_device
          ? t('accountConnect.fromDevice', { defaultValue: 'An app on this computer. Only allow it if you just pressed Connect there yourself.' })
          : request.trusted
            ? t('accountConnect.fromHost', { defaultValue: 'From {{host}}', host })
            : t('accountConnect.unknownHost', { defaultValue: 'From {{host}}. Riftn doesn\'t know this app. Only allow it if you started this and trust it.', host })}
      </p>
      {signedIn ? (
        <>
          <div className="mt-4"><SignedInAs /></div>
          <h2 className="mb-2 mt-5 text-sm font-semibold">{t('accountConnect.mayDo', { defaultValue: 'What it may do' })}</h2>
          <PermissionSwitches offered={request.scopes} on={on} onChange={setOn} disabled={busy} />
          {paysWithTokens(on) && (
            <div className="mt-4">
              <h2 className="text-sm font-semibold">{t('accountConnect.limitTitle', { defaultValue: 'Daily Token limit' })}</h2>
              <p className="mb-2 mt-0.5 text-[13px] text-white/70">{t('accountConnect.limitBody', { defaultValue: 'It can pay up to this much a day once you say yes in the chat. For more, Riftn asks you here.' })}</p>
              <TokenLimit value={limit} limits={request.token_limits} onChange={setLimit} disabled={busy} />
            </div>
          )}
          <div className="mt-5 flex flex-wrap gap-3">
            <KitButton disabled={busy || !on.length} className="min-h-11 flex-1" onClick={() => decide(true)}>{t('accountConnect.allow', { defaultValue: 'Allow connection' })}</KitButton>
            <KitButton variant="quiet" disabled={busy} className="min-h-11 flex-1" onClick={() => decide(false)}>{t('accountConnect.deny', { defaultValue: 'Cancel' })}</KitButton>
          </div>
          <p className="mt-3 text-[13px] text-white/70">{t('accountConnect.changeLater', { defaultValue: 'You can change this or disconnect at any time on riftn.com/connect.' })}</p>
        </>
      ) : <div className="mt-5"><SignInButton /></div>}
      {error && <p role="alert" className="mt-4 text-sm text-red-300">{error}</p>}
    </PageSection>
  );
}
