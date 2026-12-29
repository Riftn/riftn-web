import { useEffect, useLayoutEffect, useState } from 'react';
import { onlineManager, useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { Switch } from '@/components/ui/switch';
import { twitchMirror } from '@/lib/api/dehub/twitch-mirror';
import { revealSettingAnchor } from '@/lib/settings-search';
import { SettingsButton, SettingsRow } from './SettingsRow';
import { useAuth } from '@/contexts/AuthContext';

const TwitchMark = () => (
  <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden>
    <path d="M11.571 4.714h1.715v5.143H11.57zm4.715 0H18v5.143h-1.714zM6 0 1.714 4.286v15.428h5.143V24l4.286-4.286h3.428L22.286 12V0zm14.571 11.143-3.428 3.428h-3.429l-3 3v-3H6.857V1.714h13.714Z" />
  </svg>
);

/**
 * Settings > Profile > Twitch: one row. Connect while there is no channel,
 * then a switch for mirroring with the channel and its state under the name.
 */
export function TwitchMirrorSettings() {
  const { t } = useTranslation();
  const { user, isAuthenticated } = useAuth();
  const address = isAuthenticated ? user?.address : undefined;
  const [confirmFor, setConfirmFor] = useState<string>();
  const [busy, setBusy] = useState(false);
  const status = useQuery({ queryKey: ['twitch-mirror', address], queryFn: twitchMirror.status, enabled: !!address, staleTime: 10_000 });
  // A failed refresh can leave the previous account and live flag in the query cache.
  const data = status.isError ? undefined : status.data;
  const failed = status.isError || (data && !data.connected && (data.state === 'error' || data.lastError));
  const live = data?.available && data.live && data.state !== 'error';
  const action = async (run: () => Promise<unknown>) => {
    setBusy(true);
    try { await run(); await status.refetch(); }
    catch { toast.error(t('twitchMirror.failed')); }
    finally { setBusy(false); }
  };

  // Consume the redirect once, even when Strict Mode replays mount effects.
  const failedMessage = t('twitchMirror.failed');
  const connectedMessage = t('twitchMirror.connected');
  useEffect(() => {
    const url = new URL(window.location.href);
    const result = url.searchParams.get('twitch');
    if (result !== 'connected' && result !== 'failed') return;
    url.searchParams.delete('twitch');
    window.history.replaceState(window.history.state, '', url);
    revealSettingAnchor('twitch-mirror');
    if (result === 'connected' && address && onlineManager.isOnline() && navigator.onLine) {
      setConfirmFor(address);
    } else {
      toast.error(failedMessage);
    }
  }, [address, failedMessage]);

  // A redirect and cached status are both insufficient proof of a new link.
  const { refetch } = status;
  useLayoutEffect(() => {
    if (!confirmFor) return;
    if (confirmFor !== address) {
      setConfirmFor(undefined);
      return;
    }
    let active = true;
    const finish = (connected: boolean) => {
      if (!active) return;
      setConfirmFor(undefined);
      if (connected && onlineManager.isOnline() && navigator.onLine) toast.success(connectedMessage);
      else toast.error(failedMessage);
    };
    void refetch({ throwOnError: true }).then(
      fresh => finish(fresh.isSuccess && fresh.data.connected === true),
      () => finish(false),
    );
    return () => { active = false; };
  }, [confirmFor, address, refetch, connectedMessage, failedMessage]);

  const state = !data?.connected ? null :
    data.state === 'error' ? 'twitchMirror.error' :
    !data.available ? 'twitchMirror.unavailable' :
    live ? 'twitchMirror.live' :
    data.state === 'starting' ? 'twitchMirror.starting' : data.enabled ? 'twitchMirror.waiting' : 'twitchMirror.disabled';
  const description = failed ? <span role="alert">{t('twitchMirror.failed')}</span> :
    data?.connected ? <>
      <span className="block text-zinc-300">{data.displayName || data.login}</span>
      <span role="status" className="block">{state ? t(state) : null}</span>
      {data.lastError ? <span className="block">{data.lastError}</span> : null}
    </> :
    null;

  // Nothing to connect yet and no way to: no row at all.
  if (data && !data.connected && !data.available && !failed) return null;

  return (
    <div>
      <SettingsRow
        htmlFor={data?.connected ? 'settings-twitch-mirror' : undefined}
        icon={<TwitchMark />}
        title={t('twitchMirror.title')}
        info={<><p>{t('twitchMirror.intro')}</p><p>{t('twitchMirror.consent')}</p></>}
        description={description}
        action={status.isPending ? null : data?.connected ? (
          <Switch id="settings-twitch-mirror" aria-label={t('twitchMirror.auto')} checked={!!data.enabled} disabled={busy || (!data.available && !data.enabled)}
            onCheckedChange={enabled => void action(() => twitchMirror.enable(enabled))} />
        ) : status.isError ? (
          <SettingsButton disabled={status.isFetching} onClick={() => void status.refetch()}>{t('twitchMirror.refresh')}</SettingsButton>
        ) : (
          <SettingsButton disabled={busy || !data?.available}
            onClick={() => void action(async () => { window.location.assign(await twitchMirror.connect()); })}>{t('twitchMirror.connect')}</SettingsButton>
        )}
      />
      {data?.connected ? (
        <div className="mt-1 flex flex-wrap gap-x-4 gap-y-2 ps-8">
          {data.postUrl && live ? <SettingsButton onClick={() => window.location.assign(data.postUrl!)}>{t('twitchMirror.open')}</SettingsButton> : null}
          {data.enabled && data.state === 'error' ? <SettingsButton disabled={busy || !data.available}
            onClick={() => void action(() => twitchMirror.enable(true))}>{t('twitchMirror.retry')}</SettingsButton> : null}
          <SettingsButton disabled={busy || status.isFetching} onClick={() => void status.refetch()}>{t('twitchMirror.refresh')}</SettingsButton>
          <SettingsButton disabled={busy} onClick={() => void action(twitchMirror.disconnect)}>{t('twitchMirror.disconnect')}</SettingsButton>
        </div>
      ) : null}
    </div>
  );
}
