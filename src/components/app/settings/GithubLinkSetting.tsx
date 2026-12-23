import { useContext, useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { BadgeCheck, Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { AuthContext } from '@/contexts/AuthContext';
import { GithubMark } from '@/components/app/profile/GithubMark';
import { githubLink, githubProfileUrl, type GithubLinkResult } from '@/lib/github-link';
import { SettingsButton, SettingsRow } from './SettingsRow';

const RESULTS: readonly GithubLinkResult[] = ['connected', 'taken', 'cancelled', 'failed'];

/**
 * GitHub in Settings → Profile → Links. Unlike the rows around it there is no
 * box to type in: the account is proven by signing in to GitHub, so the
 * profile can only ever show a GitHub its owner controls.
 */
export function GithubLinkSetting({ address }: { address?: string } = {}) {
  const { t } = useTranslation();
  // Read softly so the state gallery, which has no AuthProvider, can show it.
  const auth = useContext(AuthContext);
  const owner = address ?? auth?.user?.address;
  const [busy, setBusy] = useState(false);
  const status = useQuery({
    queryKey: ['github-link', owner],
    queryFn: githubLink.status,
    enabled: !!owner,
    staleTime: 30_000,
  });

  // Coming back from GitHub: say how it went once, then tidy the address bar.
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const result = params.get('github') as GithubLinkResult | null;
    if (!result || !RESULTS.includes(result)) return;
    params.delete('github');
    const rest = params.toString();
    window.history.replaceState(null, '', `${window.location.pathname}${rest ? `?${rest}` : ''}${window.location.hash}`);
    if (result === 'connected') toast.success(t('githubLink.connected'));
    else if (result === 'taken') toast.error(t('githubLink.taken'));
    else if (result === 'failed') toast.error(t('githubLink.failed'));
    void status.refetch();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const connect = async () => {
    setBusy(true);
    try {
      window.location.assign(await githubLink.connect());
    } catch {
      toast.error(t('githubLink.failed'));
      setBusy(false);
    }
  };

  const disconnect = async () => {
    setBusy(true);
    try {
      await githubLink.disconnect();
      await status.refetch();
      toast.success(t('githubLink.disconnected'));
    } catch {
      toast.error(t('githubLink.failed'));
    } finally {
      setBusy(false);
    }
  };

  const data = status.data;
  const linked = !!data?.connected && !!data.login;
  return (
    <div id="github-link">
      <SettingsRow
        anchor="github-link"
        icon={<GithubMark className="size-5" />}
        title="GitHub"
        info={<p>{t('githubLink.hint')}</p>}
        description={status.isPending ? t('common.loading') : linked ? (
          <a
            href={githubProfileUrl(data!.login!)}
            target="_blank"
            rel="noopener noreferrer me"
            className="flex min-w-0 items-center gap-1.5 text-zinc-300 [@media(hover:hover)]:hover:underline"
          >
            <span className="truncate">@{data!.login}</span>
            <BadgeCheck className="size-4 shrink-0 text-emerald-400" aria-label={t('githubLink.verifiedAria')} />
          </a>
        ) : data && !data.available ? t('githubLink.unavailable') : null}
        action={status.isPending ? null : linked ? (
          <SettingsButton disabled={busy} onClick={() => void disconnect()}>{t('githubLink.disconnect')}</SettingsButton>
        ) : (
          <SettingsButton disabled={busy || (data ? !data.available : status.isError)} onClick={() => void connect()}>
            {busy ? <Loader2 className="size-3.5 animate-spin" /> : null}
            {t('githubLink.connect')}
          </SettingsButton>
        )}
      />
    </div>
  );
}
