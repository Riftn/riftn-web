import { useTranslation } from 'react-i18next';
import { Globe } from 'lucide-react';
import { toast } from 'sonner';
import { useAuth } from '@/contexts/AuthContext';
import { SettingsButton, SettingsRow } from './SettingsRow';

/** The domain in every fediverse handle. */
export const FEDIVERSE_DOMAIN = 'riftn.com';

/**
 * Settings → Profile → Fediverse. The address Mastodon (and every other
 * ActivityPub app) can follow this account at — @username@riftn.com (it was
 * @username@dehub.io before the domain move; the old address still finds the
 * account, and remote followers are moved over by the API). The federation
 * itself is server-side (riftn-backend src/activitypub);
 * private accounts and accounts without a username are not federated.
 */
export function FediverseHandleSetting() {
  const { t } = useTranslation();
  const { user } = useAuth() as any;
  const username = String(user?.username || '').replace(/^@/, '');
  const isPrivate = !!(user?.isPrivate || user?.customs?.isPrivate);
  const handle = username ? `@${username}@${FEDIVERSE_DOMAIN}` : '';

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(handle);
      toast.success(t('fediverse.copied'));
    } catch {
      // Clipboard refused (an iframe, an old browser): the handle is selectable.
    }
  };

  return (
    <SettingsRow
      anchor="fediverse"
      icon={<Globe />}
      title={t('fediverse.title')}
      info={<p>{t('fediverse.description')}</p>}
      description={!username ? t('fediverse.noUsername') : isPrivate ? t('fediverse.privateNote') : <span className="select-all break-all">{handle}</span>}
      action={username && !isPrivate ? <SettingsButton onClick={() => void copy()}>{t('fediverse.copy')}</SettingsButton> : null}
    />
  );
}
