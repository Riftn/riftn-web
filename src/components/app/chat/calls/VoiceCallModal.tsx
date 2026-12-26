import { useShareControls } from './useShareControls';
import React, { useState } from 'react';
import { CallDuration } from './CallDuration';
import { Phone, PhoneOff } from 'lucide-react';
import ChatIcon from '@/components/ui/cut-icons/chat';
import MicOff from '@/components/ui/cut-icons/mic-off';
import Volume2 from '@/components/ui/cut-icons/volume';
import Mic from '@/components/ui/cut-icons/mic';
import Video from '@/components/ui/cut-icons/video';
import { useTranslation } from 'react-i18next';
import { useCall } from '@/contexts/CallContext';
import { useMessageCallPeer } from './useMessageCallPeer';
import {
  CallStage,
  CallIdentity,
  CallControl,
  CallDock,
  CallPill,
  CallWave,
  usePeerIdentity,
} from './CallChrome';
import { CallPlaybackControl } from './CallPlaybackControl';
import { PeerScreenStage, ScreenShareBar, ScreenShareControl } from './CallScreenShare';
import { CallCaptionsControl, CallCaptionsOverlay } from './CallCaptions';

const VoiceCallModal: React.FC = () => {
  const {
    isCallActive,
    isIncoming,
    isRinging,
    peerReached,
    isReconnecting,
    currentCall,
    peerAddress,
    isConnecting,
    isMuted,
    remoteAudioRef,
    endCall,
    acceptCall,
    rejectCall,
    toggleMute,
    toggleCamera,
    isMinimized,
    minimizeCall,
    peerScreenOn,
  } = useCall();

  const { t } = useTranslation();
  const messageCallPeer = useMessageCallPeer();
  const [audioNeedsInteraction, setAudioNeedsInteraction] = useState(false);

  const peer = usePeerIdentity(isIncoming ? currentCall?.caller_address || peerAddress : peerAddress);

  const handleUserInteraction = async () => {
    if (remoteAudioRef?.current && isCallActive) {
      try {
        await remoteAudioRef.current.play();
        setAudioNeedsInteraction(false);
      } catch {
        setAudioNeedsInteraction(true);
      }
    }
  };

  const isVisible = isCallActive || isIncoming || isConnecting;

  const controls = useShareControls(
    currentCall && isCallActive && !isMinimized && !isReconnecting && peerScreenOn
      ? currentCall.id : null,
  );

  if (!isVisible || !currentCall || currentCall.call_type !== 'audio' || isMinimized) {
    return null;
  }

  const statusText = isRinging
    ? t(peerReached ? 'calls.ringing' : 'calls.calling')
    : isReconnecting
      ? t('calls.reconnecting')
      : isConnecting
      ? t('calls.connecting')
      : <CallDuration fallback="00:00" />;

  const openMessages = () => {
    if (isRinging) endCall();
    else minimizeCall();
    messageCallPeer(peerAddress, peer);
  };

  return (
    <CallStage
      peer={peer}
      direct
      onMinimize={isIncoming ? undefined : minimizeCall}
      minimizeLabel={t('calls.minimize')}
      onMessage={isCallActive ? openMessages : undefined}
      messageLabel={t('messages.message')}
      live={isCallActive && peerScreenOn}
      remote={isCallActive && peerScreenOn ? <PeerScreenStage target={controls.target} peer={peer} /> : undefined}
    >
      <audio
        ref={remoteAudioRef}
        autoPlay
        playsInline
        className="hidden"
        onPlay={() => setAudioNeedsInteraction(false)}
        onAbort={() => setAudioNeedsInteraction(true)}
      />

      {isCallActive ? <ScreenShareBar /> : null}
      {isCallActive && peerScreenOn ? (
        <div className="call-stage__top">
          <div className="call-stage__chip">
            <span>{peer.name}</span>
            <span>{statusText}</span>
          </div>
        </div>
      ) : null}

      <div onClick={handleUserInteraction} hidden={isCallActive && peerScreenOn}>
        <CallIdentity
          kindIcon={Phone}
          kindLabel={t(isIncoming ? 'calls.incoming' : 'calls.voiceCall')}
          peer={peer}
          status={isIncoming ? undefined : statusText}
          ringing={isIncoming || isRinging}
          announceStatus={!isCallActive}
        >
          {isCallActive ? <CallWave paused={isMuted} /> : null}
        </CallIdentity>
      </div>

      <div className="call-stage__foot">
        {isCallActive ? <CallCaptionsOverlay /> : null}
        {audioNeedsInteraction && (
          <button type="button" className="call-stage__hint" onClick={handleUserInteraction}>
            <Volume2 className="h-4 w-4" />
            <span>{t('calls.tapToEnableAudio')}</span>
          </button>
        )}
        {isRinging ? <CallPill icon={ChatIcon} label={t('messages.message')} onClick={openMessages} quiet /> : null}
        <CallDock hidden={controls.hidden}>
          <CallPlaybackControl />
          <CallControl
            icon={isMuted ? MicOff : Mic}
            label={isMuted ? t('calls.unmute') : t('calls.mute')}
            onClick={() => {
              toggleMute();
              handleUserInteraction();
            }}
            active={isMuted}
          />
          {/* Turn this into a video call, while it rings or once answered. */}
          {isCallActive || (isRinging && !isIncoming) ? (
            <CallControl icon={Video} label={t('calls.camera')} onClick={toggleCamera} />
          ) : null}
          {isCallActive ? <ScreenShareControl /> : null}
          {isCallActive ? <CallCaptionsControl /> : null}
        </CallDock>
        {isIncoming ? (
          <div className="call-row call-row--ringing">
            <CallControl icon={PhoneOff} label={t('calls.decline')} onClick={rejectCall} />
            <CallControl
              icon={Phone}
              label={t('calls.accept')}
              onClick={() => {
                acceptCall();
                handleUserInteraction();
              }}
              primary
            />
          </div>
        ) : (
          <CallControl icon={PhoneOff} label={isCallActive ? t('calls.end') : t('common.cancel', 'Cancel')} onClick={endCall} primary />
        )}
      </div>
    </CallStage>
  );
};

export default VoiceCallModal;
