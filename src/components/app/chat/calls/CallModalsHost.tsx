import { lazy, Suspense, useEffect } from 'react';
import { useCall } from '@/contexts/CallContext';
import { startCallRingback, stopCallRingback } from '@/lib/call-ringtone';

const IncomingCallPreview = lazy(() => import('./IncomingCallPreview'));
const VoiceCallModal = lazy(() => import('./VoiceCallModal'));
const VideoCallModal = lazy(() => import('./VideoCallModal'));
const GroupCallModal = lazy(() => import('./GroupCallModal'));
const CallEndedScreen = lazy(() => import('./CallEndedScreen'));
const CallCaptionPublisher = lazy(() => import('./CallCaptions').then(m => ({ default: m.CallCaptionPublisher })));
const CallMiniPlayer = lazy(() => import('./CallMiniPlayer').then(m => ({ default: m.CallMiniPlayer })));

/** Keep incoming coordination mounted; download call surfaces only for a call. */
export function CallModalsHost() {
  const { currentCall, isIncoming, isMinimized, callSummary, isRinging, peerReached, captionRoom } = useCall();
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
  const screen = currentCall.group_id ? <GroupCallModal /> : currentCall.call_type === 'video' ? <VideoCallModal /> : <VoiceCallModal />;
  return <Suspense fallback={null}>
    {/* Outside the screens so minimising the call keeps subtitles going. */}
    {captionRoom ? <CallCaptionPublisher /> : null}
    {isIncoming ? <IncomingCallPreview key={currentCall.id}>{screen}</IncomingCallPreview>
      : isMinimized ? <CallMiniPlayer /> : screen}
  </Suspense>;
}
