import { useCallback, useContext, useEffect, useRef, useState, type CSSProperties } from 'react';
import { useTranslation } from 'react-i18next';
import { ArrowUpRight, ChevronRight } from 'lucide-react';
import { toast } from 'sonner';
import { AuthContext } from '@/contexts/AuthContext';
import { KitButton, PageSection } from '@/components/app/page-kit/PageKit';
import { Switch } from '@/components/ui/switch';
import { ChatGPTManualSteps } from '@/components/ConnectChatGPTLink';
import { TokenLimit, TokenLimitTitle } from '@/components/connect/ConnectionControls';
import { PlugMark, RiftnTile } from '@/components/connect/PlugMark';
import { CONNECT_APPS, CONNECT_SWITCHES, connectRows, isOn, switched, type ConnectRow, type ConnectSwitch } from '@/lib/connect-apps';
import { TOKEN_LIMIT, useConnector, type Connection } from '@/lib/account-connector';
import { useIsTabletOrMobile } from '@/hooks/use-viewport-query';
import { askConfirm } from '@/lib/ask';
import { cn } from '@/lib/utils';
import { formatCount } from '@/lib/format-count';
import { errorLine } from '@/lib/error-line';
import '@/components/connect/plug-line.css';

/** Row height, and where the middle of its dot sits. */
const ROW = 76, DOT = 20, MIDDLE = ROW / 2;
const PAGE = 'https://riftn.com/connect';

/** Riftn, the apps on one line under it, and the switches of the chosen one. */
export default function PlugIn({ preview }: { preview?: Connection[] }) {
  const { t, i18n } = useTranslation();
  const call = useConnector();
  const phone = useIsTabletOrMobile();
  const signedIn = !!useContext(AuthContext)?.isAuthenticated || !!preview;
  const [connections, setConnections] = useState<Connection[] | null>(preview ?? null);
  const [chosen, setChosen] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const panel = useRef<HTMLDivElement>(null);
  // Changes go out one after the other, each with the full list, so quick taps end where the person left them.
  const queue = useRef<Promise<unknown>>(Promise.resolve()), waiting = useRef(0);

  const explain = useCallback((e: unknown) => setError(errorLine(e, t('accountConnect.failed'))), [t]);
  const load = useCallback(async () => {
    if (preview || !signedIn) return;
    try {
      const { connections: linked } = await call('connections');
      if (!waiting.current) { setConnections(linked); setError(''); }
    } catch (e) { explain(e); }
  }, [call, explain, preview, signedIn]);
  // Connecting happens in the other app, so look again whenever the person comes back here.
  useEffect(() => {
    void load();
    let last = Date.now();
    const back = () => { if (document.visibilityState === 'visible' && Date.now() - last > 3000) { last = Date.now(); void load(); } };
    document.addEventListener('visibilitychange', back);
    window.addEventListener('focus', back);
    return () => { document.removeEventListener('visibilitychange', back); window.removeEventListener('focus', back); };
  }, [load]);

  const rows = connectRows(connections ?? []);
  const loading = signedIn && !connections && !error;
  const row = rows.find(item => item.key === chosen) ?? rows.find(item => item.connection) ?? rows[0];
  const last = rows.reduce((found, item, index) => (item.connection ? index : found), -1);

  function pick(key: string) {
    setChosen(key);
    if (phone) requestAnimationFrame(() => panel.current?.scrollIntoView({ block: 'nearest', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }));
  }
  const patch = (id: string, values: Partial<Connection>) => setConnections(items => items?.map(item => item.id === id ? { ...item, ...values } : item) ?? null);
  function send(route: string, body: object) {
    if (preview) return;
    setError('');
    waiting.current += 1;
    queue.current = queue.current.then(() => call(route, body)).then(() => { waiting.current -= 1; }, async e => {
      waiting.current -= 1;
      // Shows what is really allowed again.
      await load();
      explain(e);
    });
  }
  async function disconnect({ name, connection }: ConnectRow) {
    if (!connection || !(await askConfirm(t('plugIn.disconnectAsk', { defaultValue: 'Disconnect {{app}}?', app: name }), { action: t('accountConnect.disconnect'), danger: true }))) return;
    // The row of a known app stays and empties. One that leaves the line hands the panel back.
    const gone = () => setConnections(items => items?.filter(item => item.id !== connection.id) ?? null);
    if (preview) return gone();
    setBusy(true); setError('');
    try { await call('disconnect', { id: connection.id }); gone(); } catch (e) { explain(e); } finally { setBusy(false); }
  }
  function flip(item: ConnectSwitch, on: boolean) {
    const connection = row.connection;
    if (!connection) return;
    const scopes = switched(item, connection.scopes, on);
    // An app that may do nothing is a disconnected one.
    if (!scopes.length) return void disconnect(row);
    patch(connection.id, { scopes, ...(item.id === 'pay' && on ? { daily_tokens: connection.daily_tokens ?? TOKEN_LIMIT } : {}) });
    send('permissions', { id: connection.id, scopes });
  }

  const label: Record<ConnectSwitch['id'], string> = {
    account: t('plugIn.account', { defaultValue: 'See your account and numbers' }),
    post: t('plugIn.post', { defaultValue: 'Post, block and edit your profile' }),
    community: t('accountConnect.canCommunity', { defaultValue: 'Communities, events and shops' }),
    create: t('accountConnect.canGenerate', { defaultValue: 'Use your Creator Studio balance' }),
    messages: t('accountConnect.canMessages', { defaultValue: 'Read and send messages' }),
    agents: t('accountConnect.canAgents', { defaultValue: 'Act as your agents' }),
    gpu: t('accountConnect.canGpu', { defaultValue: 'Rent GPUs on your network account' }),
    pay: t('accountConnect.canSpend', { defaultValue: 'Pay with your tokens' }),
  };
  const day = (ms: number) => new Date(ms).toLocaleDateString(i18n.language.replace('_', '-'), { month: 'short', day: 'numeric' });
  const { connection } = row, app = CONNECT_APPS.find(item => item.id === row.app);
  const chatgpt = row.app === 'chatgpt', held = connection?.scopes ?? [];
  const limit = connection?.daily_tokens ?? TOKEN_LIMIT, pays = held.includes('dehub:spend') || held.includes('dehub:ads');
  // Cursor and VS Code don't run on a phone or tablet.
  const touch = phone && matchMedia('(pointer: coarse)').matches;
  const onComputer = (item: ConnectRow) => touch && !item.connection && CONNECT_APPS.some(known => known.id === item.app && 'desktop' in known);

  async function copyLink() {
    try { await navigator.clipboard.writeText(PAGE); toast.success(t('connectGuide.copied')); } catch { toast.error(t('connectGuide.copyFailed')); }
  }

  return (
    <div id="apps" className="scroll-mt-24 lg:grid lg:grid-cols-[1.1fr_1fr] lg:items-start lg:gap-5">
      <PageSection>
        <div className="relative lg:p-4">
          <RiftnTile size={64} />
          <ul className="relative" aria-busy={loading}>
            <li aria-hidden="true" data-plug-pick className="absolute end-0 start-[50px] top-2 rounded-xl" style={{ height: ROW - 16, transform: `translateY(${rows.indexOf(row) * ROW}px)` }} />
            {last >= 0 && <li aria-hidden="true" data-plug-light className="absolute start-[27px] top-0 z-10 -mt-[5px] size-2.5 rounded-full bg-current" style={{ '--plug-run': `${last * ROW + MIDDLE}px` } as CSSProperties} />}
            {rows.map((item, index) => (
              <li key={item.key} className="relative" style={{ '--plug-step': index, '--plug-from-end': rows.length - 1 - index } as CSSProperties}>
                <span aria-hidden="true" data-plug-wire={index <= last ? 'on' : ''} className="absolute start-[30px] w-1"
                  style={index ? { top: MIDDLE + DOT / 2 - ROW, height: ROW - DOT } : { top: 0, height: MIDDLE - DOT / 2 }} />
                <button type="button" aria-pressed={item === row} onClick={() => pick(item.key)} className="relative flex w-full items-center gap-3 pe-3 ps-[22px] max-[380px]:gap-2 lg:gap-4 text-start" style={{ minHeight: ROW }}>
                  <span aria-hidden="true" data-plug-node={item.connection ? 'on' : ''} className="size-5 shrink-0 rounded-full" />
                  <PlugMark of={item.app} size={30} />
                  <span className={cn('flex-1', item.key === item.connection?.id ? 'min-w-0' : 'min-w-fit')}>
                    <span className="block truncate text-[17px] font-semibold">{item.name}</span>
                    {/* Two of the same app, or one Riftn doesn't know: say which one this is. */}
                    {item.connection && item.key === item.connection.id && (
                      <span className="block truncate text-[13px] opacity-75">{[!item.app && item.connection.host, item.connection.used_at && t('accountConnect.lastUsed', { defaultValue: 'Last used {{when}}', when: day(item.connection.used_at) })].filter(Boolean).join(' · ')}</span>
                    )}
                  </span>
                  {/* The names of other apps are longer, and their dot already says they are connected. */}
                  <span className={cn('min-w-0 truncate text-sm font-medium transition-opacity duration-200 max-[380px]:text-[13px]', item.key === item.connection?.id && 'max-lg:sr-only')} style={{ opacity: loading ? 0 : item.connection ? 1 : 0.76 }}>
                    {item.connection ? t('accountConnect.connected', { defaultValue: 'Connected' }) : onComputer(item) ? t('plugIn.onComputer', { defaultValue: 'On a computer' }) : t('plugIn.connect', { defaultValue: 'Connect' })}
                  </span>
                  <ChevronRight aria-hidden="true" className="size-4 shrink-0 opacity-60 lg:hidden rtl:rotate-180" />
                </button>
              </li>
            ))}
          </ul>
        </div>
      </PageSection>

      <PageSection className="mt-3 scroll-mb-24 lg:mt-0" aria-labelledby="plug-panel">
        <div ref={panel} className="scroll-mb-24 lg:p-4">
          <h2 id="plug-panel" className="mb-2 flex items-center gap-3 text-[17px] font-semibold">
            <PlugMark of={row.app} size={24} /><span className="min-w-0 break-words">{t('plugIn.may', { defaultValue: 'What {{app}} may do', app: row.name })}</span>
          </h2>
          <ul className="divide-y divide-white/10">
            {CONNECT_SWITCHES.map(item => {
              const never = chatgpt && (item.id === 'pay' || item.id === 'gpu');
              return (
                <li key={item.id}>
                  <label className="flex min-h-[50px] items-center gap-3 py-1.5">
                    <span className="min-w-0 flex-1 text-[15px] font-medium leading-snug">
                      {label[item.id]}
                      {(never || (item.id === 'pay' && pays)) && (
                        <span className="block text-[13px] font-normal opacity-75">
                          {never ? t('plugIn.notInChatgpt', { defaultValue: 'Not in ChatGPT' }) : limit > 0 && t('plugIn.spentOf', { defaultValue: '{{spent}} of {{limit}} today', spent: formatCount(connection?.spent_today ?? 0), limit: formatCount(limit) })}
                        </span>
                      )}
                    </span>
                    <Switch checked={!never && isOn(item, held)} disabled={!connection || never || busy} onCheckedChange={on => flip(item, on)} />
                  </label>
                </li>
              );
            })}
          </ul>
          {connection && pays && !chatgpt && (
            <div className="border-t border-white/10 pt-3">
              <TokenLimitTitle>{t('accountConnect.limitBody', { defaultValue: 'It can pay up to this much a day once you say yes in the chat. For more, Riftn asks you here.' })}</TokenLimitTitle>
              <TokenLimit value={limit} disabled={busy} onChange={daily_tokens => { patch(connection.id, { daily_tokens }); send('limit', { id: connection.id, daily_tokens }); }} />
            </div>
          )}
          <div className="mt-4 grid">
            {connection ? (
              <KitButton variant="quiet" className="min-h-12" disabled={busy} onClick={() => disconnect(row)}>{t('plugIn.disconnectApp', { defaultValue: 'Disconnect {{app}}', app: row.name })}</KitButton>
            ) : onComputer(row) ? (
              <KitButton className="min-h-12" onClick={copyLink}>{t('plugIn.copyLink', { defaultValue: 'Copy the link for your computer' })}</KitButton>
            ) : (
              <a data-kit-button="primary" className="min-h-12" href={app?.url} {...(app && 'desktop' in app ? {} : { target: '_blank', rel: 'noopener noreferrer' })}>
                {t('plugIn.connectApp', { defaultValue: 'Connect {{app}}', app: row.name })}<ArrowUpRight className="size-4" aria-hidden="true" />
              </a>
            )}
          </div>
          {chatgpt && !connection && <ChatGPTManualSteps />}
          {error && <p role="alert" className="mt-3 text-sm text-red-300">{error}</p>}
        </div>
      </PageSection>
    </div>
  );
}
