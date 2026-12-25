import { Check } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useAuth } from '@/contexts/AuthContext';
import { formatTokens, useJackpotCopy, useJackpotStatus } from '@/lib/jackpot';
import { tokenLabel } from '@/lib/token-label';

/** The foot under the jackpot in the Stories viewer: what an entry costs, or that you are in, beside the key that opens it. */
export function JackpotControl({ onPress, label }: { onPress: () => void; label: string }) {
  const { t } = useTranslation();
  const { tx, lang } = useJackpotCopy();
  const { isAuthenticated } = useAuth();
  const { data } = useJackpotStatus(isAuthenticated);
  const open = data?.status === 'open' && Date.parse(data.drawAt) > Date.now() + data.offset;
  const enter = open && !data.you?.entered && !data.you?.reason;
  return (
    <>
      <div data-sv-bar>
        {data?.you?.entered ? <><Check aria-hidden /><b>{tx('youreIn')}</b></>
          : open ? <><span>{tx('entryLabel')}</span><b>{formatTokens(data.entry, lang)} {tokenLabel()}</b></>
          : data?.result ? <b>{tx('merry')}</b>
          : data ? <b>{tx('closed')}</b> : null}
      </div>
      <button type="button" data-sv-open onClick={onPress} title={enter ? tx('enter') : label}>
        {enter ? t('stories.do.enter', { defaultValue: 'Enter' }) : t('stories.do.open', { defaultValue: 'Open' })}
      </button>
    </>
  );
}
