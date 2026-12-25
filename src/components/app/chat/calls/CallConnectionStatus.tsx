import { useTranslation } from 'react-i18next';
import { useCall } from '@/contexts/CallContext';

// Keep the live region separate from the clock and the mini player's button.
export function CallConnectionStatus() {
  const { isCallActive, isReconnecting } = useCall();
  const { t } = useTranslation();
  return (
    <span role="status" aria-atomic="true" className="sr-only">
      {isCallActive ? t(isReconnecting ? 'calls.reconnecting' : 'calls.connected') : null}
    </span>
  );
}
