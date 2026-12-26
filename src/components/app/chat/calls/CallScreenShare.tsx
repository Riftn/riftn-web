import React from 'react';
import { ScreenShare, ScreenShareOff } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useCall } from '@/contexts/CallContext';
import type { GroupScreen } from '@/hooks/use-call';
import { CallControl, peerInitial, usePeerIdentity, type PeerIdentity } from './CallChrome';

/**
 * Screen share in a call (voice or video, 1:1 or group).
 *
 * The sharer gets a "Share screen" control in the dock (computers only, phones
 * have no screen picker) and a bar with Stop while it runs. In a 1:1 call the
 * other person sees the screen big, fitted rather than cropped, with the
 * sharer's face in a corner: their camera on a video call, their picture on a
 * voice call. In a group call the screen takes the town hall stage and
 * everyone sits in the strip under it (GroupScreenShot).
 */
export function ScreenShareControl() {
  const { t } = useTranslation();
  const { screenShareAvailable, isSharingScreen, toggleScreenShare } = useCall();
  if (!screenShareAvailable && !isSharingScreen) return null;
  return (
    <CallControl
      icon={isSharingScreen ? ScreenShareOff : ScreenShare}
      label={isSharingScreen ? t('calls.stopSharing', { defaultValue: 'Stop' }) : t('calls.shareScreen', { defaultValue: 'Screen' })}
      onClick={toggleScreenShare}
      active={isSharingScreen}
    />
  );
}

/** "You're sharing your screen" with Stop, at the top of the call. */
export function ScreenShareBar() {
  const { t } = useTranslation();
  const { isSharingScreen, toggleScreenShare } = useCall();
  if (!isSharingScreen) return null;
  return (
    <div className="call-share-bar" role="status">
      <span className="call-share-bar__dot" aria-hidden />
      <span className="call-share-bar__text">{t('calls.sharingYourScreen', { defaultValue: "You're sharing your screen" })}</span>
      <button type="button" className="call-share-bar__stop" onClick={toggleScreenShare}>
        {t('calls.stopSharing', { defaultValue: 'Stop' })}
      </button>
    </div>
  );
}

/**
 * The other person's screen, filling the stage. `face` is their camera (a
 * video call); without it their picture sits in the corner instead.
 */
export function PeerScreenStage({ peer, face, target }: { peer: PeerIdentity; target?: React.ReactNode; face?: React.ReactNode }) {
  const { t } = useTranslation();
  const { attachPeerScreen } = useCall();
  return (
    <div className="call-screen">
      <div ref={attachPeerScreen} className="call-screen__video" />
      {target}
      <div className="call-screen__label" data-on-media>
        <ScreenShare className="h-3.5 w-3.5" aria-hidden />
        <span>{t('calls.peerSharing', { defaultValue: '{{name}} is sharing', name: peer.name })}</span>
      </div>
      <div className="call-screen__face" data-on-media data-keep-dark>
        {face ?? (
          peer.avatarUrl
            ? <img src={peer.avatarUrl} alt="" className="call-screen__avatar" />
            : <span className="call-screen__avatar call-screen__initial">{peerInitial(peer.name)}</span>
        )}
      </div>
    </div>
  );
}

/** A screen shared into a group call, on the town hall stage. */
export function GroupScreenShot({ screen, target }: { screen: GroupScreen; target?: React.ReactNode }) {
  const { t } = useTranslation();
  const { attachGroupScreen } = useCall();
  const sharer = usePeerIdentity(screen.wallet ?? '');
  return (
    <div className="th-shot th-shot--screen">
      <div ref={attachGroupScreen} className="call-screen__video" />
      {target}
      <div className="call-screen__label call-screen__label--stage" data-on-media>
        <ScreenShare className="h-3.5 w-3.5" aria-hidden />
        <span>{screen.wallet
          ? t('calls.peerSharing', { defaultValue: '{{name}} is sharing', name: sharer.name })
          : t('calls.screenShare', { defaultValue: 'Screen share' })}</span>
      </div>
    </div>
  );
}
