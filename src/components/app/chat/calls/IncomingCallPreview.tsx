import { useState, type ReactNode } from 'react';
import { Phone, PhoneOff } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import Video from '@/components/ui/cut-icons/video';
import { useCall } from '@/contexts/CallContext';
import { CallControl, peerInitial, usePeerIdentity } from './CallChrome';

export default function IncomingCallPreview({ children }: { children: ReactNode }) {
  const { currentCall, peerAddress, acceptCall, rejectCall } = useCall();
  const { t } = useTranslation();
  const [expanded, setExpanded] = useState(false);
  const peer = usePeerIdentity(currentCall?.caller_address || peerAddress);
  if (!currentCall) return null;
  if (expanded) return children;

  const video = currentCall.call_type === 'video';
  const group = currentCall.group_id;
  const name = group ? currentCall.group_name || t('calls.group', 'Group') : peer.name;
  const kind = group
    ? video ? t('calls.groupVideoCall', 'Group video call') : t('calls.groupVoiceCall', 'Group voice call')
    : t(video ? 'calls.incomingVideo' : 'calls.incoming');
  const detail = group ? `${kind} · ${peer.name}` : kind;

  return (
    <div className="call-mini call-incoming" role="region" aria-label={kind}>
      <div className="call-mini__body">
        <div className="call-mini__row">
          <button type="button" className="call-mini__who" onClick={() => setExpanded(true)}
            aria-label={`${t('calls.expand')}: ${name}, ${detail}`}>
            {peer.avatarUrl ? <img src={peer.avatarUrl} alt="" /> : <span>{peerInitial(name)}</span>}
            <span className="min-w-0" aria-live="polite">
              <span className="call-mini__name">{name}</span>
              <span className="call-mini__time">{detail}</span>
            </span>
          </button>
          <CallControl compact icon={PhoneOff} label={t('calls.decline')} onClick={rejectCall} />
          <CallControl compact primary icon={video ? Video : Phone} label={t('calls.accept')} onClick={acceptCall} />
        </div>
      </div>
    </div>
  );
}
