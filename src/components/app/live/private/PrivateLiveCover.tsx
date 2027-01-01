/** A private live in a feed, for someone who is not in it. Opening the post is the way to ask. */
import { useTranslation } from 'react-i18next';
import Lock from '@/components/ui/cut-icons/privacy';
import type { PrivateLiveView } from '@/lib/api/dehub/private-live';
import './private-live.css';

export function PrivateLiveCover({ view, cover, ended }: { view?: PrivateLiveView; cover?: string; ended?: boolean }) {
  const { t } = useTranslation();
  const line = view?.status === 'waiting'
    ? t('privateLive.inRoom', { defaultValue: "You're in the waiting room" })
    : ended || view?.status === 'declined' || view?.status === 'removed'
      ? null
      : t('privateLive.ask', { defaultValue: 'Ask to join' });
  return (
    <div className="private-cover" data-private-live-cover data-keep-dark>
      {cover && <span aria-hidden><img src={cover} alt="" loading="lazy" decoding="async" /></span>}
      <div>
        <Lock className="h-6 w-6" />
        <b>{t('privateLive.switch', { defaultValue: 'Private live' })}</b>
        {line && <i>{line}</i>}
      </div>
    </div>
  );
}

/** Where its chat would be: that opens with the live. */
export function PrivateLiveChatNote({ hostName }: { hostName: string }) {
  const { t } = useTranslation();
  return <p className="px-3 py-4 text-sm text-zinc-300">{t('privateLive.chatShut', { defaultValue: 'The chat opens when {{name}} lets you in.', name: hostName })}</p>;
}
