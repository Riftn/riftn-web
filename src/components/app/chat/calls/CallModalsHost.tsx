import { lazy, Suspense, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { useCall } from '@/contexts/CallContext';
import { startCallRingback, startCallRingtone, stopCallRingback, stopCallRingtone } from '@/lib/call-ringtone';

const VoiceCallModal = lazy(() => import('./VoiceCallModal'));
const VideoCallModal = lazy(() => import('./VideoCallModal'));
const GroupCallModal = lazy(() => import('./GroupCallModal'));
const CallEndedScreen = lazy(() => import('./CallEndedScreen'));
const CallCaptionPublisher = lazy(() => import('./CallCaptions').then(m => ({ default: m.CallCaptionPublisher })));
const CallMiniPlayer = lazy(() => import('./CallMiniPlayer').then(m => ({ default: m.CallMiniPlayer })));

/** Keep incoming coordination mounted; download call surfaces only for a call. */
export function CallModalsHost() {
  const { currentCall, isMinimized, callSummary, isIncoming, isRinging, peerReached, captionRoom } = useCall();
  const { t } = useTranslation();
  const incomingLine = currentCall?.call_type === 'video' && !currentCall.group_id ? t('calls.incomingVideo') : t('calls.incoming');
  // Ring for as long as a call is waiting; answering, declining or the caller
  // giving up all clear isIncoming, which stops it.
  useEffect(() => {
    if (!isIncoming) return;
    startCallRingtone(`📞 ${incomingLine}`);
    return stopCallRingtone;
  }, [isIncoming, incomingLine]);
  // The caller hears "calling" until the other device has the call, then a
  // ring until it is answered or given up. A group ring has no per-phone
  // receipt, so it rings straight away.
  const ringbackKind = peerReached || currentCall?.group_id ? 'ringing' : 'calling';
  useEffect(() => {
    if (!isRinging) return;
    startCallRingback(ringbackKind);
    return stopCallRingback;
  }, [isRinging, ringbackKind]);
  if (!currentCall) return callSummary ? <Suspense fallback={null}><CallEndedScreen /></Suspense> : null;
  return <Suspense fallback={null}>
    {/* Outside the screens so minimising the call keeps subtitles going. */}
    {captionRoom ? <CallCaptionPublisher /> : null}
    {isMinimized ? <CallMiniPlayer /> : currentCall.group_id ? <GroupCallModal /> : currentCall.call_type === 'video' ? <VideoCallModal /> : <VoiceCallModal />}
  </Suspense>;
}
