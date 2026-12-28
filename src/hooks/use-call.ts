import { ensureWalletSession } from '@/lib/wallet-session';
import { walletScopedClient } from '@/lib/supabase-wallet-client';
import { useTranslation as _useCopy } from 'react-i18next';
import { useState, useRef, useCallback, useEffect, useMemo } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { apiCall, getAuthToken } from '@/lib/api/dehub/core';
import { peerTakesMyCalls, takesCallFrom } from '@/lib/api/dehub/call-privacy';
import { useAuth } from '@/contexts/AuthContext';
import { toast } from 'sonner';
import { simpleCallCheck, debugAllCalls } from '@/utils/simple-call-check';
import { formatCallDuration } from '@/lib/call-duration';
import { primeCallAudio, startCallRingtone, stopCallRingtone } from '@/lib/call-ringtone';
import { visualActivity } from '@/lib/visual-activity';
import { leaseChannel, type ChannelLease } from '@/lib/realtime-channel-lease';
import type { RealtimeChannel } from '@supabase/supabase-js';
import { callBackgroundSettings, loadCallBackground, loadCallBackgroundPhoto, saveCallBackground, type CallBackgroundId } from '@/lib/calls/call-background';
import type { BackgroundStage } from '@/lib/studio/background';
import type { FaceFilterId, FaceFilterStage, StageLook } from '@/lib/studio/face-filters';
import { countFilterUse, drawFilterOverlay, hasOverlay, loadFrameImage, lookCss, type MadeFilter } from '@/lib/made-filters';
import { loadCallFaceFilter, saveCallFaceFilter } from '@/lib/calls/call-background';
import { moderateCall, NO_CALL_MODERATION, readCallModeration, removedMinutesLeft, type CallModAction, type GroupCallModeration } from '@/lib/api/dehub/group-call-moderation';
import { callScreenUid, canShareScreen, isCallScreenUid, isScreenUid, screenOwnerUid } from '@/lib/calls/screen-share';
import { groupCallChannel, groupCallPresenceTopic, groupCallUid, presenceList, groupCallLoad, readGroupCallRoster, GROUP_CALL_MAX_RING, PUBLIC_CHAT_CALL_ID } from '@/lib/group-call';

export interface CallSession {
  id: string; caller_address: string; recipient_address: string;
  status: 'ringing' | 'connected' | 'ended'; call_type: 'audio' | 'video';
  signaling_data?: any; created_at: string;
  /** Set on a group call: the group whose room this is. */
  group_id?: string | null; group_name?: string | null;
}
/** Someone else in a group call's room. */
export interface GroupParticipant {
  uid: number;
  /** From the room's presence; null for the moment between joining and announcing. */
  wallet: string | null;
  audio: boolean; video: boolean; speaking: boolean;
  /** A moderator muted them: nobody in the call hears them until a moderator unmutes them. */
  modMuted?: boolean;
}
export interface GroupCallTarget { id: string; name: string }
/** A shared screen in a group call: its own uid in the room, and whose it is once the roster says. */
export interface GroupScreen { uid: number; wallet: string | null }
/** How a call finished, kept briefly so the stage can say so and offer a way back. */
export type CallOutcome = 'ended' | 'declined' | 'no_answer' | 'missed';
export interface CallSummary {
  peerAddress: string; callType: 'audio' | 'video'; outcome: CallOutcome;
  /** Formatted length of a call that connected; null for one that never did. */
  duration: string | null;
  /** Set when it was a group call: the group's name stands in for the peer. */
  groupName?: string | null;
}
export interface UseCallReturn {
  isGroupCall: boolean;
  groupParticipants: GroupParticipant[];
  /** Is your own microphone picking up speech right now (group tiles). */
  selfSpeaking: boolean;
  /** Every camera slot in this group call is taken by someone else: yours stays off until one frees up. */
  groupCamerasFull: boolean;
  attachGroupVideo: (uid: number) => (node: HTMLDivElement | null) => void;
  /** Live voice levels (0..1) in a group call: each uid that is sending sound, and you as 0. Cheap enough to read every frame. */
  readGroupLevels: () => Map<number, number>;
  /**
   * Ring the group's members (notification + incoming screen) and open its
   * room. Refused with a toast when the room is full; a video call starts
   * with the camera off when the cameras are.
   */
  startGroupCall: (group: GroupCallTarget, members: string[], callType?: 'audio' | 'video') => Promise<void>;
  /** Step into a group's room without ringing anyone (Public Chat, or a call already going). Same limits. */
  joinGroupCall: (group: GroupCallTarget, callType?: 'audio' | 'video') => Promise<void>;
  /** Who the chat's moderators muted or removed in this group call, and whether you are one of them. */
  groupModeration: GroupCallModeration;
  /** A moderator muted you: the mic stays off until one unmutes you. */
  modMuted: boolean;
  moderateGroupMember: (wallet: string, action: CallModAction) => Promise<boolean>;
  /** The caller's side while the other phone is still ringing. */
  isRinging: boolean;
  /** While ringing: the other person's device has the call ("Ringing"), not just the server ("Calling"). */
  peerReached: boolean;
  /** Your own connection dropped and the call is trying to get back. */
  isReconnecting: boolean;
  callSummary: CallSummary | null; dismissCallSummary: () => void;
  isCallActive: boolean; isIncoming: boolean; currentCall: CallSession | null;
  isConnecting: boolean; isMuted: boolean; isCameraOff: boolean; isUserOffline: boolean;
  callFailureReason: 'user_offline' | 'technical_error' | null;
  clearCallFailure: () => void; isMinimized: boolean;
  minimizeCall: () => void; maximizeCall: () => void; callStartedAt: number | null;
  mediaRevision: number; peerAddress: string;
  localVideoRef: React.RefObject<HTMLDivElement>; remoteVideoRef: React.RefObject<HTMLDivElement>;
  attachLocalVideo: (node: HTMLDivElement | null) => void;
  attachRemoteVideo: (node: HTMLDivElement | null) => void;
  remoteAudioRef: React.RefObject<HTMLAudioElement>;
  startCall: (recipientAddress: string, callType?: 'audio' | 'video') => Promise<void>;
  endCall: () => void; acceptCall: () => void; rejectCall: () => void;
  playbackDevice: string;
  setPlaybackDevice: (deviceId: string) => Promise<boolean>;
  toggleMute: () => void; toggleCamera: () => void; switchCamera: () => void;
  localVideoTrack: React.MutableRefObject<any>; debugCallState: () => void;
  checkForCalls: () => Promise<void>;
  setCallMessageHandler: (handler: ((content: string) => void) | null) => void;
  /** The call's room once it is live (`dm-call-<id>` or `group-call-<group>`), for subtitles. */
  captionRoom: string | null;
  /** Wallets whose subtitles this call shows: the two people, or everyone in the group room. */
  captionSpeakers: string[];
  /** The raw microphone, read by live subtitles. */
  getMicStream: () => MediaStream | null;
  /** Everyone else's volume (100 = normal), lowered under a dubbed line. */
  setCallVolume: (volume: number) => void;
  /** What is behind you on a video call: off, blur, a scene or your photo. Remembered between calls. */
  callBackground: CallBackgroundId;
  /** The effect is loading (the first time takes a second or two). */
  callBackgroundBusy: boolean;
  /** Pick a background. `photo` is a data URL, for 'photo'. */
  setCallBackground: (id: CallBackgroundId, photo?: string | null) => void;
  /** Shades, cat, crown or hearts that follow your face on a video call. Remembered between calls. */
  callFaceFilter: FaceFilterId;
  setCallFaceFilter: (id: FaceFilterId) => void;
  /** A filter someone made, on your camera: its look, wash, edges and frame, plus its face prop. This call only. */
  callMadeFilter: MadeFilter | null;
  setCallMadeFilter: (filter: MadeFilter | null) => void;
  /** You are sending your screen into the call (1:1 or group). */
  isSharingScreen: boolean;
  /** The other person is sharing their screen. */
  peerScreenOn: boolean;
  /** This call and this browser can share a screen (a live call on a computer). */
  screenShareAvailable: boolean;
  /** A screen someone shares into this group call: the newest one when several do. */
  groupScreen: GroupScreen | null;
  /** Where that group screen plays, fitted, never cropped. */
  attachGroupScreen: (node: HTMLDivElement | null) => void;
  /** Start or stop sharing your screen. */
  toggleScreenShare: () => void;
  /** Where the other person's shared screen plays. */
  attachPeerScreen: (node: HTMLDivElement | null) => void;
}
type GroupRemote = { audio: any; video: any; silenced?: boolean };
type CallMedia = {
  peerLostTimer?: ReturnType<typeof setTimeout> | null;
  client: any; audio: any; audioReady?: boolean; video: any; remoteVideo: any; remoteAudio: any; closed: boolean;
  remotes: Map<number, GroupRemote>; presence: ChannelLease | null;
  /** Your camera is being sent (on and unmuted). Group calls announce it so others can count cameras. */
  camOn?: boolean;
  /** Tell the group room your camera changed. */
  announce?: () => void;
  /** Re-reads who the moderators muted or removed (group calls). */
  modTimer?: ReturnType<typeof setInterval> | null;
  /**
   * The camera effects, while any is on: raw camera -> background -> face
   * filter. The last stage's canvas track is what the camera track sends
   * (replaceTrack); `raw` is the real camera, which keeps running underneath
   * and is ours to stop.
   */
  fx?: { raw: MediaStreamTrack; bg: BackgroundStage | null; face: FaceFilterStage | null } | null;
  /** Effect changes run one at a time. */
  fxQueue?: Promise<void>;
  /** Your shared screen: its own client in the room, joined on the first share. */
  screen?: { client: any; track: any | null } | null;
  /** The other person's shared screen. */
  peerScreen?: any;
  /** Screens shared into a group call, oldest first (uid -> track). */
  groupScreens?: Map<number, any>;
};
/** The starter's own side of a group call has no row of its own. */
const isSessionId = (id: string) => id !== 'pending' && !id.startsWith('group:');
/** Plays the group's newest shared screen into its box, fitted rather than cropped. */
function playGroupScreen(media: CallMedia, node: HTMLDivElement | null) {
  const screens = media.groupScreens;
  if (!node || !screens?.size) return;
  const track = [...screens.values()][screens.size - 1];
  track?.play(node, { fit: 'contain' });
}
const callChecksVisible = () => document.visibilityState !== 'hidden';
/**
 * How long a 1:1 call rings before the caller gives up, counted from the tap.
 * Just inside the other phone's 45s ring window, so the call ends as "no
 * answer" on this side instead of the callee's timeout reading as a decline.
 */
const CALL_RING_MS = 40_000;
const CALL_STATUS_POLL_MS = 1500;
const PEER_LOST_GRACE_MS = 30_000;

function stopCameraEffects(media: CallMedia) {
  // The camera track was sending the effect's canvas, so closing it left the real camera on.
  const fx = media.fx;
  media.fx = null;
  if (fx) {
    try { fx.face?.stop(); } catch {}
    try { fx.bg?.stop(); } catch {}
    try { fx.raw.stop(); } catch {}
  }
}

export const useCall = (): UseCallReturn => {
  const { t: _copy } = _useCopy();
  const [isCallActive, setIsCallActive] = useState(false);
  const [isIncoming, setIsIncoming] = useState(false);
  const [currentCall, setCurrentCall] = useState<CallSession | null>(null);
  const [isConnecting, setIsConnecting] = useState(false);
  const [isMuted, setMutedState] = useState(false);
  const mutedRef = useRef(false);
  const setIsMuted = useCallback((muted: boolean) => {
    mutedRef.current = muted;
    setMutedState(muted);
  }, []);
  const [playbackDevice, setPlaybackDeviceState] = useState('');
  const playbackDeviceRef = useRef('');
  const [isCameraOff, setIsCameraOff] = useState(false);
  const [isUserOffline, setIsUserOffline] = useState(false);
  const [callFailureReason, setCallFailureReason] = useState<'user_offline' | 'technical_error' | null>(null);
  const [isMinimized, setIsMinimized] = useState(false);
  const [callStartedAt, setCallStartedAt] = useState<number | null>(null);
  const [mediaRevision, setMediaRevision] = useState(0);
  const [callSummary, setCallSummary] = useState<CallSummary | null>(null);
  const [peerReached, setPeerReached] = useState(false);
  const [isReconnecting, setIsReconnecting] = useState(false);
  /** Call credentials asked for while the phone rings, so answering skips that round trip. */
  const tokenPrefetchRef = useRef<{ channel: string; request: Promise<any> } | null>(null);
  const [groupParticipants, setGroupParticipants] = useState<GroupParticipant[]>([]);
  const [selfSpeaking, setSelfSpeaking] = useState(false);
  const [groupCamerasFull, setGroupCamerasFull] = useState(false);
  const [isSharingScreen, setIsSharingScreen] = useState(false);
  const [peerScreenOn, setPeerScreenOn] = useState(false);
  const shareStartingRef = useRef(false);
  const peerScreenNodeRef = useRef<HTMLDivElement | null>(null);
  const [groupScreen, setGroupScreen] = useState<GroupScreen | null>(null);
  const groupScreenNodeRef = useRef<HTMLDivElement | null>(null);
  const camerasFullRef = useRef(false);
  /** Set for a group video call joined while every camera slot was taken. */
  const startCameraOffRef = useRef(false);
  const [callBackground, setCallBackgroundState] = useState<CallBackgroundId>(() => loadCallBackground());
  const [callBackgroundBusy, setCallBackgroundBusy] = useState(false);
  const [callFaceFilter, setCallFaceFilterState] = useState<FaceFilterId>(() => loadCallFaceFilter());
  const callFaceFilterRef = useRef<FaceFilterId>(callFaceFilter);
  const [callMadeFilter, setCallMadeFilterState] = useState<MadeFilter | null>(null);
  const callMadeLookRef = useRef<StageLook | null>(null);
  const callBackgroundRef = useRef<{ id: CallBackgroundId; photo: string | null } | null>(null);
  if (!callBackgroundRef.current) {
    const id = loadCallBackground();
    callBackgroundRef.current = { id, photo: id === 'photo' ? loadCallBackgroundPhoto() : null };
  }
  const rosterRef = useRef<Map<number, string>>(new Map());
  const [groupModeration, setGroupModeration] = useState<GroupCallModeration>(NO_CALL_MODERATION);
  const moderationRef = useRef<GroupCallModeration>(NO_CALL_MODERATION);
  /** A moderator muted you: the mic stays off until one unmutes you. */
  const [modMuted, setModMuted] = useState(false);
  const modMutedRef = useRef(false);
  /** The room volume last asked for (Agora's 0..100+ scale), to give back to someone a moderator unmutes. */
  const callVolumeRef = useRef(100);
  const speakingRef = useRef<Set<number>>(new Set());
  /** Ring rows a group call's starter wrote, so an unanswered start can stop the phones. */
  const groupRingIdsRef = useRef<string[]>([]);
  /** Reading a room before stepping in: a second tap waits for it. */
  const joiningGroupRef = useRef(false);
  const summaryTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const dismissCallSummary = useCallback(() => {
    if (summaryTimerRef.current) clearTimeout(summaryTimerRef.current);
    summaryTimerRef.current = null;
    setCallSummary(null);
  }, []);
  const currentCallRef = useRef<CallSession | null>(null);
  const startedAtRef = useRef<number | null>(null);
  const generationRef = useRef(0);
  const ringCheckRef = useRef<{ wallet: string; generation: number; recover: boolean } | null>(null);
  const joiningRef = useRef(false);
  const mediaRef = useRef<CallMedia | null>(null);
  const localVideoTrack = useRef<any>(null);
  const callMessageHandlerRef = useRef<((content: string) => void) | null>(null);
  /** The chat this call was placed from. Its notes go there even if that chat is closed, or another one is open, by the end. */
  const callNoteRef = useRef<((content: string) => void) | null>(null);
  const callTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pollingIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const localVideoRef = useRef<HTMLDivElement>(null);
  const remoteVideoRef = useRef<HTMLDivElement>(null);
  const remoteAudioRef = useRef<HTMLAudioElement>(null);
  const { walletAddress: userAddress } = useAuth();
  const callClient = useMemo(() => userAddress ? walletScopedClient(userAddress) : supabase, [userAddress]);

  const publishCall = useCallback((call: CallSession | null) => {
    if (!call) {
      setIsMuted(false);
      playbackDeviceRef.current = '';
      setPlaybackDeviceState('');
      setPeerReached(false);
      setIsReconnecting(false);
      tokenPrefetchRef.current = null;
    }
    currentCallRef.current = call;
    setCurrentCall(call);
  }, [setIsMuted]);
  const setCallMessageHandler = useCallback((handler: ((content: string) => void) | null) => {
    callMessageHandlerRef.current = handler;
  }, []);
  const markEnded = useCallback(async (call: CallSession | null, answered = true) => {
    if (!call) return;
    const ringIds = groupRingIdsRef.current;
    groupRingIdsRef.current = [];
    try {
      // A group call nobody picked up stops every phone it set ringing. Once
      // somebody is in the room, leaving it is just leaving; the rest carry on.
      if (call.group_id && ringIds.length && !answered) {
        await callClient.from('call_sessions').update({ status: 'ended' }).in('id', ringIds).eq('status', 'ringing');
      }
      if (!isSessionId(call.id)) return;
      await callClient.from('call_sessions').update({ status: 'ended' }).eq('id', call.id);
    }
    catch (error) { console.warn('Call status update failed', error); }
  }, [callClient]);
  const clearTimers = useCallback(() => {
    stopCallRingtone();
    if (callTimeoutRef.current) clearTimeout(callTimeoutRef.current);
    if (pollingIntervalRef.current) clearInterval(pollingIntervalRef.current);
    callTimeoutRef.current = null;
    pollingIntervalRef.current = null;
  }, []);
  const disposeMedia = useCallback(async (media: CallMedia | null) => {
    if (!media) return;
    if (!media.closed) {
      media.closed = true;
      if (media.peerLostTimer) clearTimeout(media.peerLostTimer);
      // Release independently so a failed camera close cannot keep the mic alive.
      for (const track of [media.audio, media.video]) {
        try { track?.stop(); } catch {}
        try { track?.close(); } catch {}
      }
      stopCameraEffects(media);
      for (const track of [media.remoteAudio, media.remoteVideo, media.peerScreen, ...(media.groupScreens?.values() ?? [])]) { try { track?.stop(); } catch {} }
      media.peerScreen = null;
      media.groupScreens?.clear();
      const screenTrack = media.screen?.track;
      if (screenTrack) { try { screenTrack.close(); } catch {} }
      if (media.screen) media.screen.track = null;
      try { media.screen?.client?.removeAllListeners(); } catch {}
      for (const remote of media.remotes.values()) {
        for (const track of [remote.audio, remote.video]) { try { track?.stop(); } catch {} }
      }
      media.remotes.clear();
      if (media.modTimer) clearInterval(media.modTimer);
      media.modTimer = null;
      // The chat's "Join call" pill holds the same channel, so letting go of it does not take you
      // off the list: without this the room showed you in it after you hung up.
      try { void media.presence?.channel.untrack(); } catch {}
      try { media.presence?.release(); } catch {}
      media.presence = null;
      try { media.client?.removeAllListeners(); } catch {}
    }
    // Retry leaving if a pending join completed after the first teardown.
    try { await media.client?.leave(); } catch {}
    try { await media.screen?.client?.leave(); } catch {}
  }, []);
  const finishCall = useCallback(async (reason?: Exclude<CallOutcome, 'ended'>, notifyPeer = true) => {
    const call = currentCallRef.current;
    const startedAt = startedAtRef.current;
    generationRef.current += 1;
    joiningRef.current = false;
    publishCall(null);
    startedAtRef.current = null;
    clearTimers();
    const media = mediaRef.current;
    mediaRef.current = null;
    localVideoTrack.current = null;
    setCallStartedAt(null);
    setIsCallActive(false); setIsIncoming(false); setIsConnecting(false);
    setIsCameraOff(false); setIsMinimized(false);
    setGroupParticipants([]); setSelfSpeaking(false); setGroupCamerasFull(false);
    setIsSharingScreen(false); setPeerScreenOn(false); setGroupScreen(null);
    camerasFullRef.current = false; startCameraOffRef.current = false;
    rosterRef.current = new Map(); speakingRef.current = new Set();
    moderationRef.current = NO_CALL_MODERATION; setGroupModeration(NO_CALL_MODERATION);
    modMutedRef.current = false; setModMuted(false);
    visualActivity.setCall(false, false);
    // Only the person who placed the call writes the note, into the chat they
    // placed it from. A group call never has one.
    const writeNote = callNoteRef.current;
    callNoteRef.current = null;
    if (call && startedAt != null && !call.group_id) {
      writeNote?.(`📞 ${call.call_type === 'video' ? 'Video' : 'Voice'} call ended · ${formatCallDuration(startedAt)}`);
    }
    const outcome: CallOutcome | null = startedAt != null ? 'ended' : reason ?? null;
    if (call && outcome) {
      const mine = call.caller_address.toLowerCase() === userAddress?.toLowerCase();
      if (summaryTimerRef.current) clearTimeout(summaryTimerRef.current);
      setCallSummary({
        peerAddress: call.group_id ? call.caller_address : mine ? call.recipient_address : call.caller_address,
        callType: call.call_type, outcome,
        duration: startedAt != null ? formatCallDuration(startedAt) : null,
        groupName: call.group_id ? call.group_name || '' : null,
      });
      summaryTimerRef.current = setTimeout(() => { summaryTimerRef.current = null; setCallSummary(null); }, 6000);
    }
    await Promise.all([disposeMedia(media), notifyPeer ? markEnded(call, startedAt != null) : undefined]);
  }, [publishCall, clearTimers, disposeMedia, markEnded, userAddress]);
  const endCall = useCallback(() => finishCall(), [finishCall]);
  /** The far side closed the call. Before anyone answered, that is a decline (ours) or a missed call (theirs). */
  const remoteClosed = useCallback(() => {
    const call = currentCallRef.current;
    if (!call) return;
    if (call.group_id) {
      // One member hanging up is not the end of a group call. The only ping
      // that matters is the starter cancelling while this phone still rings.
      if (startedAtRef.current == null && !joiningRef.current && call.status === 'ringing'
        && call.recipient_address.toLowerCase() === userAddress?.toLowerCase()) void finishCall('missed');
      return;
    }
    if (startedAtRef.current != null || call.status !== 'ringing' || joiningRef.current) { void finishCall(); return; }
    if (call.caller_address.toLowerCase() === userAddress?.toLowerCase()) {
      callNoteRef.current?.(call.call_type === 'video' ? '📵 Video call declined' : '📵 Voice call declined');
      void finishCall('declined');
    } else void finishCall('missed');
  }, [finishCall, userAddress]);

  /** Push the room's remotes, names and talkers into render state. */
  const syncGroup = useCallback((media: CallMedia) => {
    if (media.closed) return;
    const roster = rosterRef.current;
    const speaking = speakingRef.current;
    const { muted, removed } = moderationRef.current;
    const now = Date.now();
    const out = new Set(removed.filter(entry => new Date(entry.until).getTime() > now).map(entry => entry.wallet));
    const people: GroupParticipant[] = [];
    for (const [uid, remote] of media.remotes) {
      const wallet = roster.get(uid) ?? null;
      const silenced = !!wallet && (muted.includes(wallet) || out.has(wallet));
      // Muted or removed by a moderator: silent on every screen, not just theirs.
      if (silenced !== !!remote.silenced) {
        remote.silenced = silenced;
        try { remote.audio?.setVolume?.(silenced ? 0 : callVolumeRef.current); } catch { /* track gone */ }
      }
      if (wallet && out.has(wallet)) continue;
      people.push({
        uid, wallet, audio: !!remote.audio && !silenced, video: !!remote.video, speaking: speaking.has(uid) && !silenced,
        modMuted: !!wallet && muted.includes(wallet),
      });
    }
    setGroupParticipants(people);
    // The newest shared screen goes on the big stage; its owner is the person uid under it.
    const screens = [...(media.groupScreens?.keys() ?? [])];
    const screenUid = screens.length ? screens[screens.length - 1] : null;
    const screen = screenUid == null ? null : { uid: screenUid, wallet: roster.get(screenOwnerUid(screenUid)) ?? null };
    setGroupScreen(previous => (previous?.uid === screen?.uid && previous?.wallet === screen?.wallet ? previous : screen));
  }, []);

  /**
   * Puts the chosen background and face filter on the camera that is being
   * sent, or takes them off. The last effect's canvas replaces the camera
   * track's picture in place (replaceTrack), so nothing is unpublished and
   * the other side sees no gap; the real camera keeps running underneath for
   * the effects to read. The background always reads the real camera, and
   * the face filter reads whatever is before it, so toggling the background
   * under a face filter moves the filter onto the new picture.
   */
  const applyEffects = useCallback((media: CallMedia) => {
    const restoreCamera = async (video: any) => {
      const fx = media.fx;
      if (!fx) return;
      media.fx = null;
      try { await video.replaceTrack(fx.raw, false); } catch (error) { console.warn('Camera restore failed', error); }
      fx.face?.stop();
      fx.bg?.stop();
      setMediaRevision(revision => revision + 1);
    };
    const run = async () => {
      const video = media.video;
      if (!video || media.closed) return;
      const { id, photo } = callBackgroundRef.current ?? { id: 'none' as const, photo: null };
      const face = callFaceFilterRef.current;
      const madeLook = callMadeLookRef.current;
      const fx = media.fx ?? null;
      if (id === 'none' && face === 'none' && !madeLook) { await restoreCamera(video); return; }
      const raw: MediaStreamTrack | undefined = fx?.raw ?? video.getMediaStreamTrack?.();
      if (!raw) return;
      setCallBackgroundBusy(true);
      const started: { stop: () => void }[] = [];
      const retired: { stop: () => void }[] = [];
      try {
        let bg = fx?.bg ?? null;
        if (id === 'none') {
          if (bg) retired.push(bg);
          bg = null;
        } else {
          const { mode, opts } = await callBackgroundSettings(id, photo);
          if (bg) bg.setMode(mode, opts);
          else {
            const { startBackgroundStage } = await import('@/lib/studio/background');
            bg = await startBackgroundStage(raw, mode, opts);
            started.push(bg);
          }
        }
        let faceStage = fx?.face ?? null;
        const faceSource = bg?.track ?? raw;
        if (face === 'none' && !madeLook) {
          if (faceStage) retired.push(faceStage);
          faceStage = null;
        } else if (faceStage && faceStage.source === faceSource) {
          faceStage.setFilter(face);
          faceStage.setLook(madeLook);
        } else {
          if (faceStage) retired.push(faceStage);
          const { startFaceFilterStage } = await import('@/lib/studio/face-filters');
          faceStage = await startFaceFilterStage(faceSource, face, madeLook);
          started.push(faceStage);
        }
        if (media.closed || media.video !== video) { started.forEach(stage => stage.stop()); return; }
        const out = faceStage?.track ?? bg?.track ?? raw;
        const sending = fx ? fx.face?.track ?? fx.bg?.track ?? fx.raw : raw;
        if (out !== sending) await video.replaceTrack(out, false);
        media.fx = { raw, bg, face: faceStage };
        retired.forEach(stage => stage.stop());
        if (out !== sending) setMediaRevision(revision => revision + 1);
      } catch (error) {
        started.forEach(stage => stage.stop());
        throw error;
      } finally {
        setCallBackgroundBusy(false);
      }
    };
    const next = (media.fxQueue ?? Promise.resolve()).then(run).catch(async error => {
      console.warn('Call effects failed', error);
      if (media.closed) return;
      callBackgroundRef.current = { id: 'none', photo: null };
      callFaceFilterRef.current = 'none';
      callMadeLookRef.current = null;
      setCallBackgroundState('none');
      setCallFaceFilterState('none');
      setCallMadeFilterState(null);
      if (media.video) await restoreCamera(media.video);
      toast.error(_copy('calls.backgroundFailed', { defaultValue: "Background effects can't run on this device." }));
    });
    media.fxQueue = next;
    return next;
  }, [_copy]);
  /**
   * What the chat's moderators decided for this call: a removed person leaves,
   * a muted one has their mic held off, and everyone else's screen silences
   * and hides them too.
   */
  const applyModeration = useCallback((media: CallMedia, next: GroupCallModeration) => {
    if (media.closed || mediaRef.current !== media) return;
    moderationRef.current = next;
    setGroupModeration(next);
    const me = userAddress?.toLowerCase() ?? '';
    if (me && removedMinutesLeft(next, me) > 0) {
      toast(_copy('calls.removedByMod', { defaultValue: 'A moderator removed you from this call' }));
      void finishCall();
      return;
    }
    const muted = !!me && next.muted.includes(me);
    if (muted !== modMutedRef.current) {
      modMutedRef.current = muted;
      setModMuted(muted);
      if (muted) {
        if (media.audio) { void media.audio.setMuted(true); setIsMuted(true); }
        toast(_copy('calls.mutedByMod', { defaultValue: 'A moderator muted you' }));
      } else {
        toast(_copy('calls.unmutedByMod', { defaultValue: 'A moderator unmuted you. Tap the mic to talk.' }));
      }
    }
    syncGroup(media);
  }, [userAddress, _copy, finishCall, syncGroup, setIsMuted]);
  const refreshModeration = useCallback((media: CallMedia, groupId: string) => {
    readCallModeration(groupId).then(next => applyModeration(media, next)).catch(error => console.warn('Call moderation read failed', error));
  }, [applyModeration]);

  const requestCallToken = useCallback((channelName: string, uid: number | null) => {
    const authToken = getAuthToken();
    const headers = authToken && userAddress
      ? { 'x-dehub-token': authToken, 'x-wallet-address': userAddress.toLowerCase() } : undefined;
    return supabase.functions.invoke('agora-token', {
      body: { channelName, role: 'publisher', ...(uid != null ? { uid } : {}) }, ...(headers ? { headers } : {}),
    });
  }, [userAddress]);

  const joinAgoraChannel = useCallback(async (call: CallSession, generation: number, dropIn = false): Promise<boolean> => {
    const current = () => generationRef.current === generation && currentCallRef.current?.id === call.id;
    if (!current()) return false;
    const groupId = call.group_id || null;
    const channelName = groupId ? groupCallChannel(groupId) : `dm-call-${call.id}`;
    const ownUid = groupId && userAddress ? groupCallUid(userAddress.toLowerCase()) : 0;
    const me = userAddress?.toLowerCase() ?? '';
    const peerWallet = groupId ? '' : (call.caller_address.toLowerCase() === me ? call.recipient_address : call.caller_address).toLowerCase();
    /** A shared screen in a 1:1 call: ours (never subscribed) or theirs (shown big). */
    const ownScreen = (uid: unknown) => !groupId && isCallScreenUid(uid, me);
    const peerScreen = (uid: unknown) => !groupId && isCallScreenUid(uid, peerWallet);
    /** A screen shared into a group call: never a person, never a tile of its own. */
    const groupScreenUid = (uid: unknown) => !!groupId && isScreenUid(uid);
    let media: CallMedia | null = null;
    try {
      if (groupId && userAddress) {
        // Removed by a moderator a moment ago: stay out until the time is up.
        const standing = await readCallModeration(groupId).catch(() => null);
        if (!current()) return false;
        const minutes = standing ? removedMinutesLeft(standing, userAddress) : 0;
        if (minutes > 0) {
          toast.error(_copy('calls.removedByMod', { defaultValue: 'A moderator removed you from this call' }), {
            description: _copy('calls.removedFor', { count: minutes, defaultValue: 'You can join again in {{count}} min.' }),
          });
          return false;
        }
        if (standing) { moderationRef.current = standing; setGroupModeration(standing); }
      }
      const prefetched = !groupId && tokenPrefetchRef.current?.channel === channelName ? tokenPrefetchRef.current.request : null;
      tokenPrefetchRef.current = null;
      const { data, error } = await (prefetched ?? requestCallToken(channelName, groupId ? ownUid : null));
      if (!current()) return false;
      if (error || data?.error || !data?.appId || !data?.token) throw new Error('Could not get call credentials');
      const AgoraRTC = (await import('agora-rtc-sdk-ng')).default;
      if (!current()) return false;
      AgoraRTC.setLogLevel(3);
      const client = AgoraRTC.createClient({ mode: 'rtc', codec: 'vp8' });
      media = { client, audio: null, video: null, remoteVideo: null, remoteAudio: null, closed: false, remotes: new Map(), presence: null };
      const ownedMedia = media;
      mediaRef.current = media;
      // Agora rejoins by itself after a network drop; say so instead of
      // freezing silently, and end the call if it gives up for good.
      client.on('connection-state-change', (state: string, _previous: string, reason?: string) => {
        if (!current() || ownedMedia.closed) return;
        if (state === 'RECONNECTING' || state === 'CONNECTED') setIsReconnecting(state === 'RECONNECTING' || !!ownedMedia.peerLostTimer);
        if (state === 'DISCONNECTED' && reason && reason !== 'LEAVE') {
          console.warn('Call connection lost', reason);
          setCallFailureReason('technical_error');
          void endCall();
        }
      });
      /** Somebody is on the other end: the call is live and its clock starts. */
      const markLive = () => {
        publishCall({ ...currentCallRef.current!, status: 'connected' });
        setIsCallActive(true); setIsConnecting(false);
        if (callTimeoutRef.current) clearTimeout(callTimeoutRef.current);
        callTimeoutRef.current = null;
        if (pollingIntervalRef.current) clearInterval(pollingIntervalRef.current);
        pollingIntervalRef.current = null;
        // Publishing audio, video or a replacement camera shares one clock.
        if (startedAtRef.current == null) {
          startedAtRef.current = Date.now();
          setCallStartedAt(startedAtRef.current);
        }
      };
      if (!groupId) {
        // A peer can join with their microphone muted and have nothing to publish.
        client.on('user-joined', (remoteUser: any) => {
          if (ownScreen(remoteUser?.uid) || peerScreen(remoteUser?.uid)) return;
          if (!current() || ownedMedia.closed) return;
          if (ownedMedia.peerLostTimer) {
            clearTimeout(ownedMedia.peerLostTimer);
            ownedMedia.peerLostTimer = null;
            setIsReconnecting(client.connectionState === 'RECONNECTING');
          }
          markLive();
        });
      }
      // A voice peer can republish while subscription or speaker selection is pending.
      const directVoice = !groupId && call.call_type === 'audio';
      let voiceRevision = 0;
      const dropVoiceTrack = () => {
        voiceRevision++;
        try { ownedMedia.remoteAudio?.stop(); } catch { /* already stopped */ }
        ownedMedia.remoteAudio = null;
      };
      client.on('user-published', async (remoteUser: any, mediaType: 'audio' | 'video') => {
        if (!current() || ownedMedia.closed) return;
        if (ownScreen(remoteUser.uid)) return;
        if (groupScreenUid(remoteUser.uid)) {
          // Your own screen is never played back to you.
          if (mediaType !== 'video' || isCallScreenUid(remoteUser.uid, me)) return;
          try {
            await client.subscribe(remoteUser, 'video');
            if (!current() || ownedMedia.closed) { remoteUser.videoTrack?.stop(); return; }
            const screens = ownedMedia.groupScreens ?? new Map<number, any>();
            ownedMedia.groupScreens = screens;
            const uid = Number(remoteUser.uid) >>> 0;
            screens.delete(uid);
            screens.set(uid, remoteUser.videoTrack);
            syncGroup(ownedMedia);
            setMediaRevision(revision => revision + 1);
          } catch (error) { console.warn('Group screen subscription failed', error); }
          return;
        }
        if (peerScreen(remoteUser.uid)) {
          if (mediaType !== 'video') return;
          try {
            await client.subscribe(remoteUser, 'video');
            if (!current() || ownedMedia.closed) { remoteUser.videoTrack?.stop(); return; }
            ownedMedia.peerScreen = remoteUser.videoTrack;
            const node = peerScreenNodeRef.current;
            if (node) { try { ownedMedia.peerScreen?.play(node, { fit: 'contain' }); } catch {} }
            setPeerScreenOn(true);
            setMediaRevision(revision => revision + 1);
          } catch (error) { console.warn('Screen share subscription failed', error); }
          return;
        }
        const revision = directVoice && mediaType === 'audio' ? ++voiceRevision : null;
        const superseded = () => revision !== null && revision !== voiceRevision;
        try {
          await client.subscribe(remoteUser, mediaType);
          if (superseded()) return;
          if (!current() || ownedMedia.closed) {
            remoteUser[mediaType === 'audio' ? 'audioTrack' : 'videoTrack']?.stop();
            return;
          }
          if (groupId) {
            const remote = ownedMedia.remotes.get(remoteUser.uid) ?? { audio: null, video: null };
            if (mediaType === 'audio') {
              remote.audio = remoteUser.audioTrack; remoteUser.audioTrack?.play();
              if (remote.silenced) { try { remote.audio?.setVolume?.(0); } catch { /* track gone */ } }
            }
            else remote.video = remoteUser.videoTrack;
            ownedMedia.remotes.set(remoteUser.uid, remote);
            syncGroup(ownedMedia);
            setMediaRevision(revision => revision + 1);
          } else if (mediaType === 'audio') {
            const track = remoteUser.audioTrack;
            if (directVoice && ownedMedia.remoteAudio !== track) {
              try { ownedMedia.remoteAudio?.stop(); } catch { /* already stopped */ }
            }
            ownedMedia.remoteAudio = track;
            const deviceId = playbackDeviceRef.current;
            if (track && deviceId) {
              try {
                await track.setPlaybackDevice(deviceId);
              } catch {
                if (!superseded() && current() && !ownedMedia.closed && playbackDeviceRef.current === deviceId) {
                  playbackDeviceRef.current = '';
                  setPlaybackDeviceState('');
                }
              }
            }
            if (superseded() || !current() || ownedMedia.closed) return;
            track?.play();
          } else {
            ownedMedia.remoteVideo = remoteUser.videoTrack;
            // The other person turned their camera on in a voice call: show it
            // as a video call, with this side's camera off until asked.
            const live = currentCallRef.current;
            if (live && live.call_type === 'audio' && !live.group_id) {
              if (!ownedMedia.video) setIsCameraOff(true);
              publishCall({ ...live, call_type: 'video' });
            }
            setMediaRevision(revision => revision + 1);
          }
          markLive();
        } catch (error) {
          if (superseded()) return;
          if (current() && !groupId) { console.warn('Call subscription failed', error); void endCall(); }
          else if (current()) console.warn('Group call subscription failed', error);
        }
      });
      const dropPeerScreen = () => {
        try { ownedMedia.peerScreen?.stop(); } catch {}
        ownedMedia.peerScreen = null;
        setPeerScreenOn(false);
        setMediaRevision(revision => revision + 1);
      };
      /** A group screen stopped: the stage goes back to the people (or the next screen). */
      const dropGroupScreen = (rawUid: unknown) => {
        const uid = Number(rawUid) >>> 0;
        const track = ownedMedia.groupScreens?.get(uid);
        if (!ownedMedia.groupScreens?.delete(uid)) return;
        try { track?.stop(); } catch {}
        syncGroup(ownedMedia);
        setMediaRevision(revision => revision + 1);
      };
      client.on('user-unpublished', (remoteUser: any, type: 'audio' | 'video') => {
        if (!current()) return;
        if (ownScreen(remoteUser.uid)) return;
        if (groupScreenUid(remoteUser.uid)) { if (type === 'video') dropGroupScreen(remoteUser.uid); return; }
        if (peerScreen(remoteUser.uid)) { if (type === 'video') dropPeerScreen(); return; }
        if (groupId) {
          const remote = ownedMedia.remotes.get(remoteUser.uid);
          if (!remote) return;
          try { remote[type]?.stop(); } catch {}
          remote[type] = null;
          syncGroup(ownedMedia);
          setMediaRevision(revision => revision + 1);
          return;
        }
        if (directVoice && type === 'audio') dropVoiceTrack();
        if (type === 'video') {
          ownedMedia.remoteVideo?.stop();
          ownedMedia.remoteVideo = null; setMediaRevision(revision => revision + 1);
        }
      });
      if (groupId) {
        // A member in the room counts as there before they unmute anything.
        client.on('user-joined', (remoteUser: any) => {
          if (!current() || ownedMedia.closed) return;
          if (groupScreenUid(remoteUser.uid)) return;
          if (!ownedMedia.remotes.has(remoteUser.uid)) ownedMedia.remotes.set(remoteUser.uid, { audio: null, video: null });
          syncGroup(ownedMedia);
          markLive();
        });
        client.on('user-left', (remoteUser: any, reason?: string) => {
          if (!current() || ownedMedia.closed) return;
          if (groupScreenUid(remoteUser.uid)) { dropGroupScreen(remoteUser.uid); return; }
          const remote = ownedMedia.remotes.get(remoteUser.uid);
          for (const track of [remote?.audio, remote?.video]) { try { track?.stop(); } catch {} }
          ownedMedia.remotes.delete(remoteUser.uid);
          speakingRef.current.delete(remoteUser.uid);
          syncGroup(ownedMedia);
          // Last one out: nobody left to talk to. A video room you opened stays up, and so does
          // any room whose last guest only lost their connection: they come straight back.
          const stays = (dropIn && call.call_type === 'video') || reason === 'ServerTimeOut';
          if (!ownedMedia.remotes.size && startedAtRef.current != null && !stays) void endCall();
        });
        client.enableAudioVolumeIndicator();
        client.on('volume-indicator', (levels: Array<{ uid: number | string; level: number }>) => {
          if (!current() || ownedMedia.closed) return;
          const next = new Set<number>();
          let self = false;
          for (const { uid, level } of levels) {
            if (level < 6) continue;
            if (Number(uid) === ownUid || uid === 0) self = true;
            else next.add(Number(uid));
          }
          setSelfSpeaking(previous => (previous === self ? previous : self));
          const before = speakingRef.current;
          if (next.size === before.size && [...next].every(uid => before.has(uid))) return;
          speakingRef.current = next;
          syncGroup(ownedMedia);
        });
      } else {
        client.on('user-left', (remoteUser: any, reason?: string) => {
          if (!current() || ownedMedia.closed || ownScreen(remoteUser?.uid)) return;
          if (peerScreen(remoteUser?.uid)) { dropPeerScreen(); return; }
          // Match mobile's reconnect window for a network drop. A quit still ends immediately.
          if (reason === 'ServerTimeOut' && startedAtRef.current != null) {
            if (ownedMedia.peerLostTimer) return;
            if (directVoice) dropVoiceTrack();
            setIsReconnecting(true);
            ownedMedia.peerLostTimer = setTimeout(() => {
              ownedMedia.peerLostTimer = null;
              if (current() && !ownedMedia.closed) void endCall();
            }, PEER_LOST_GRACE_MS);
            return;
          }
          void endCall();
        });
      }
      /** A blocked, busy or missing camera never ends the call: you join with it off and can turn it on later. */
      const openCamera = async () => {
        try {
          return await AgoraRTC.createCameraVideoTrack();
        } catch (error) {
          console.warn('Call camera unavailable', error);
          if (!current() || ownedMedia.closed) return null;
          ownedMedia.camOn = false;
          startCameraOffRef.current = true;
          setIsCameraOff(true);
          toast(_copy('dm.videoNoteNoCamera', { defaultValue: "Couldn't use your camera" }));
          return null;
        }
      };
      // Start direct-call self-view before joining Agora or waiting for microphone access.
      if (!groupId && call.call_type === 'video') {
        const video = await openCamera();
        if (!current() || media.closed) { video?.close(); await disposeMedia(media); return false; }
        if (video) {
          media.video = video;
          localVideoTrack.current = video;
          media.camOn = true;
          setMediaRevision(revision => revision + 1);
        }
      }
      const prepareMicrophone = async () => {
        const track = await AgoraRTC.createMicrophoneAudioTrack();
        if (!current() || ownedMedia.closed) { track.close(); return; }
        ownedMedia.audio = track;
      };
      // Direct voice calls can prepare the mic during the join. Keep publication
      // behind a successful join and the latest mute selection.
      const joining = client.join(data.appId, channelName, data.token, groupId ? ownUid : (data.uid ?? 0));
      const microphone = !groupId && call.call_type === 'audio' ? prepareMicrophone() : null;
      microphone?.catch(() => {}); // A permission denial can arrive before join settles.
      await joining;
      if (!current() || media.closed) { await disposeMedia(media); return false; }
      if (groupId && userAddress) {
        const wallet = userAddress.toLowerCase();
        // Sent on every (re)join and whenever the camera goes on or off, so the room can count cameras.
        const announce = (channel: RealtimeChannel) => {
          if (!ownedMedia.closed) void channel.track({ uid: ownUid, wallet, type: call.call_type, cam: !!ownedMedia.camOn });
        };
        ownedMedia.presence = leaseChannel(groupCallPresenceTopic(groupId), {
          listen: [{
            type: 'presence',
            filter: { event: 'sync' },
            handler: (_payload, channel) => {
              if (ownedMedia.closed) return;
              const roster = presenceList(channel.presenceState() as Record<string, unknown[]>);
              rosterRef.current = new Map(roster.map(entry => [entry.uid, entry.wallet]));
              const { camerasFull } = groupCallLoad(roster.filter(entry => entry.uid !== ownUid), null);
              camerasFullRef.current = camerasFull;
              setGroupCamerasFull(camerasFull);
              syncGroup(ownedMedia);
            },
          }, {
            // A moderator acted: read the list again (the message itself is only a nudge).
            type: 'broadcast',
            filter: { event: 'mod' },
            handler: () => refreshModeration(ownedMedia, groupId),
          }],
          onJoin: announce,
        });
        refreshModeration(ownedMedia, groupId);
        ownedMedia.modTimer = setInterval(() => refreshModeration(ownedMedia, groupId), 20_000);
        ownedMedia.announce = () => { if (ownedMedia.presence) announce(ownedMedia.presence.channel); };
      }
      await (microphone ?? prepareMicrophone());
      if (!current() || media.closed) { await disposeMedia(media); return false; }
      const audio = media.audio;
      if (groupId && userAddress && moderationRef.current.muted.includes(userAddress.toLowerCase())) {
        modMutedRef.current = true; setModMuted(true);
        setIsMuted(true);
      }
      if (groupId && call.call_type === 'video' && !startCameraOffRef.current) {
        const video = await openCamera();
        if (!current() || media.closed) { video?.close(); await disposeMedia(media); return false; }
        if (video) {
          media.video = video;
          localVideoTrack.current = video;
          media.camOn = true;
          setMediaRevision(revision => revision + 1);
        }
        media.announce?.();
      }
      // Apply the latest selection before publishing, including changes during camera setup.
      let appliedMute = false;
      while (appliedMute !== mutedRef.current) {
        appliedMute = mutedRef.current;
        await audio.setMuted(appliedMute);
        if (!current() || media.closed) { await disposeMedia(media); return false; }
      }
      media.audioReady = true;
      await client.publish([media.audio, ...(media.video ? [media.video] : [])]);
      if (!current() || media.closed) { await disposeMedia(media); return false; }
      // Named drop-in rooms also go live as soon as the host joins.
      if (groupId && (dropIn || groupId === PUBLIC_CHAT_CALL_ID)) markLive();
      // The background picked on an earlier call comes back on its own.
      if (media.video && (callBackgroundRef.current?.id !== 'none' || callFaceFilterRef.current !== 'none' || callMadeLookRef.current)) void applyEffects(media);
      return true;
    } catch (error) {
      await disposeMedia(media);
      if (current()) {
        console.warn('Call connection failed', error);
        setCallFailureReason('technical_error');
        toast.error(_copy("copy.8786057edfc1", { defaultValue: "Could not connect to call" }));
      }
      return false;
    }
  }, [userAddress, disposeMedia, publishCall, endCall, _copy, syncGroup, applyEffects, refreshModeration, setIsMuted, requestCallToken]);

  /** Nobody answered the ring yet: the phones stop, the room stays open and people can still join from the chat. */
  const armGroupRingEnd = useCallback((generation: number) => {
    if (callTimeoutRef.current) clearTimeout(callTimeoutRef.current);
    callTimeoutRef.current = setTimeout(() => {
      const call = currentCallRef.current;
      if (generationRef.current !== generation || startedAtRef.current != null || !call) return;
      const ringIds = groupRingIdsRef.current;
      groupRingIdsRef.current = [];
      clearTimers();
      startedAtRef.current = Date.now();
      setCallStartedAt(startedAtRef.current);
      publishCall({ ...call, status: 'connected' });
      setIsCallActive(true); setIsConnecting(false);
      if (ringIds.length) {
        void callClient.from('call_sessions').update({ status: 'ended' }).in('id', ringIds).eq('status', 'ringing')
          .then(({ error }: { error: unknown }) => { if (error) console.warn('Group ring stop failed', error); });
      }
    }, 45_000);
  }, [callClient, clearTimers, publishCall]);

  /** You answered and nobody is there: do not sit in an empty room. */
  const armGroupTimeout = useCallback((generation: number) => {
    if (callTimeoutRef.current) clearTimeout(callTimeoutRef.current);
    callTimeoutRef.current = setTimeout(() => {
      if (generationRef.current !== generation || startedAtRef.current != null) return;
      void finishCall('missed');
    }, 45_000);
  }, [finishCall]);

  const openGroupRoom = useCallback(async (group: GroupCallTarget, callType: 'audio' | 'video', members: string[] | null) => {
    if (!userAddress || currentCallRef.current || joiningGroupRef.current) return;
    const me = userAddress.toLowerCase();
    // Read the room first, so a full one says so before any call screen opens.
    joiningGroupRef.current = true;
    let load: ReturnType<typeof groupCallLoad>;
    try { load = groupCallLoad(await readGroupCallRoster(group.id), me); } finally { joiningGroupRef.current = false; }
    if (currentCallRef.current) return;
    if (load.full) {
      toast.error(_copy('calls.callFull', { defaultValue: 'This call is full' }), {
        description: _copy('calls.callFullHint', { defaultValue: "It already has the most people a call can take. You can join once someone leaves." }),
      });
      return;
    }
    const cameraOff = callType === 'video' && load.camerasFull;
    if (cameraOff) {
      toast(_copy('calls.camerasFull', { defaultValue: 'Cameras full' }), {
        description: _copy('calls.camerasFullJoin', { defaultValue: "You're in with your camera off. You can turn it on when someone turns theirs off." }),
      });
    }
    dismissCallSummary();
    const generation = ++generationRef.current;
    startCameraOffRef.current = cameraOff;
    setIsCameraOff(cameraOff);
    camerasFullRef.current = load.camerasFull; setGroupCamerasFull(load.camerasFull);
    const call: CallSession = {
      id: `group:${group.id}:${Date.now()}`, caller_address: me, recipient_address: me,
      status: 'ringing', call_type: callType, created_at: new Date().toISOString(),
      group_id: group.id, group_name: group.name,
    };
    groupRingIdsRef.current = [];
    publishCall(call);
    setIsMinimized(false); setCallFailureReason(null); setIsUserOffline(false); setIsConnecting(true);
    visualActivity.setCall(true, true);
    try {
      let rang = false;
      if (members) {
        const others = [...new Set(members.map(member => member.toLowerCase()))].filter(member => member !== me).slice(0, GROUP_CALL_MAX_RING);
        if (others.length) {
          const { data, error } = await callClient.from('call_sessions').insert(others.map(recipient => ({
            caller_address: me, recipient_address: recipient, call_type: callType, status: 'ringing',
            group_id: group.id, group_name: group.name,
          }))).select('id');
          if (error) throw error;
          const ids = (data ?? []).map((row: { id: string }) => row.id);
          if (generationRef.current !== generation) {
            await callClient.from('call_sessions').update({ status: 'ended' }).in('id', ids);
            return;
          }
          groupRingIdsRef.current = ids;
          rang = true;
          void ensureWalletSession(me, { preferCached: true }).then(session => {
            if (!session) throw new Error('Signed call session unavailable');
            return Promise.allSettled(ids.map(sessionId =>
              apiCall('/api/push/call-ring', { method: 'POST', body: { sessionId, walletSession: session.token }, requiresAuth: true })));
          }).catch(error => console.warn('Group ring push failed', error));
        }
      }
      const joined = await joinAgoraChannel(call, generation, !rang);
      if (generationRef.current !== generation) return;
      if (!joined) { await endCall(); return; }
      if (rang && startedAtRef.current == null) armGroupRingEnd(generation);
    } catch (error) {
      if (generationRef.current === generation) {
        console.warn('Group call start failed', error); setCallFailureReason('technical_error'); await endCall();
      }
    }
  }, [userAddress, callClient, publishCall, joinAgoraChannel, endCall, dismissCallSummary, armGroupRingEnd, _copy]);
  const startGroupCall = useCallback((group: GroupCallTarget, members: string[], callType: 'audio' | 'video' = 'audio') =>
    openGroupRoom(group, callType, members), [openGroupRoom]);
  const joinGroupCall = useCallback((group: GroupCallTarget, callType: 'audio' | 'video' = 'audio') =>
    openGroupRoom(group, callType, null), [openGroupRoom]);

  // An answer starts media setup on both ends. Only the peer joining starts the call clock.
  const armDirectJoinTimeout = useCallback((generation: number) => {
    if (callTimeoutRef.current) clearTimeout(callTimeoutRef.current);
    callTimeoutRef.current = setTimeout(() => {
      if (generationRef.current === generation && startedAtRef.current == null) void endCall();
    }, 30_000);
  }, [endCall]);

  const startCall = useCallback(async (recipientAddress: string, callType: 'audio' | 'video' = 'audio') => {
    if (!userAddress || currentCallRef.current) return;
    // Still inside the tap, so the waiting tone is allowed to sound later.
    primeCallAudio();
    // "Who can call me": asked alongside placing the call, so hanging up
    // early still works the same; a "no" ends the call before it rings.
    const allowed = peerTakesMyCalls(recipientAddress);
    const ringStartedAt = Date.now();
    dismissCallSummary();
    const generation = ++generationRef.current;
    const pending: CallSession = {
      id: 'pending', caller_address: userAddress.toLowerCase(), recipient_address: recipientAddress.toLowerCase(),
      status: 'ringing', call_type: callType, created_at: new Date().toISOString(),
    };
    publishCall(pending);
    setIsMinimized(false); setCallFailureReason(null); setIsUserOffline(false); setIsConnecting(true);
    visualActivity.setCall(true, true);
    try {
      const { data, error } = await callClient.from('call_sessions').insert({
        caller_address: pending.caller_address, recipient_address: pending.recipient_address,
        call_type: callType, status: 'ringing',
      }).select().single();
      if (error || !data) throw error ?? new Error('Could not initiate call');
      const call = data as CallSession;
      if (generationRef.current !== generation) { await markEnded(call); return; }
      publishCall(call);
      if (!(await allowed)) {
        if (generationRef.current !== generation) { await markEnded(call); return; }
        toast(_copy('settings.callsLimited', "They aren't taking calls from you right now"));
        await endCall();
        return;
      }
      if (generationRef.current !== generation) return;
      void ensureWalletSession(call.caller_address, { preferCached: true }).then(session => {
        if (!session) throw new Error('Signed call session unavailable');
        return apiCall('/api/push/call-ring', { method: 'POST', body: { sessionId: call.id, walletSession: session.token }, requiresAuth: true });
      })
        .catch(error => console.warn('Call ring push failed', error));
      callNoteRef.current = callMessageHandlerRef.current;
      callNoteRef.current?.(callType === 'video' ? '📹 Video call' : '📞 Voice call');
      const joined = await joinAgoraChannel(call, generation);
      if (generationRef.current !== generation) return;
      if (!joined) { await endCall(); return; }
      if (startedAtRef.current != null) return;
      const finishUnanswered = () => {
        if (generationRef.current !== generation || startedAtRef.current != null || currentCallRef.current?.status !== 'ringing') return;
        setCallFailureReason('user_offline'); setIsUserOffline(true);
        callNoteRef.current?.(callType === 'video' ? '📵 Missed video call' : '📵 Missed voice call');
        void finishCall('no_answer');
      };
      let checking = false;
      const checkStatus = async (final = false) => {
        if ((checking && !final) || generationRef.current !== generation) return;
        checking = true;
        try {
          const { data: status } = await callClient.from('call_sessions').select('status, signaling_data').eq('id', call.id).single();
          if (generationRef.current !== generation || startedAtRef.current != null) return;
          if (status?.status === 'ringing' && (status.signaling_data as { delivered_at?: string } | null)?.delivered_at) setPeerReached(true);
          if (status?.status === 'ended') remoteClosed();
          else if (status?.status === 'connected' && currentCallRef.current?.status === 'ringing') {
            publishCall({ ...currentCallRef.current, status: 'connected' });
            armDirectJoinTimeout(generation);
          }
        } catch (error) { console.warn('Call status check failed', error); }
        finally { checking = false; }
      };
      pollingIntervalRef.current = setInterval(checkStatus, CALL_STATUS_POLL_MS);
      callTimeoutRef.current = setTimeout(() => {
        if (generationRef.current !== generation || startedAtRef.current != null || currentCallRef.current?.status !== 'ringing') return;
        // An answer can land after the last poll or while local media is starting.
        // Give a fresh read at most one poll interval before declaring no answer.
        callTimeoutRef.current = setTimeout(finishUnanswered, CALL_STATUS_POLL_MS);
        void checkStatus(true).then(finishUnanswered);
      }, Math.max(0, CALL_RING_MS - (Date.now() - ringStartedAt)));
    } catch (error) {
      if (generationRef.current === generation) {
        console.warn('Call start failed', error); setCallFailureReason('technical_error'); await endCall();
      }
    }
  }, [userAddress, callClient, publishCall, markEnded, joinAgoraChannel, endCall, finishCall, armDirectJoinTimeout, remoteClosed, dismissCallSummary, _copy]);

  const acceptCall = useCallback(async () => {
    const call = currentCallRef.current;
    if (!call || joiningRef.current || call.status !== 'ringing') return;
    const generation = generationRef.current;
    joiningRef.current = true;
    setIsIncoming(false); setIsConnecting(true); clearTimers();
    if (!call.group_id) armDirectJoinTimeout(generation);
    try {
      const { data, error } = await callClient.from('call_sessions').update({ status: 'connected' })
        .eq('id', call.id).eq('status', 'ringing').select('id').maybeSingle();
      if (generationRef.current !== generation) return;
      if (error) throw error;
      if (!data) { await finishCall(undefined, false); return; }
      publishCall({ ...call, status: 'connected' });
      const joined = await joinAgoraChannel(call, generation);
      if (generationRef.current === generation && !joined) await endCall();
      // Answered after everyone else had already gone: do not sit in an empty room.
      else if (joined && call.group_id && startedAtRef.current == null) armGroupTimeout(generation);
    } catch (error) {
      if (generationRef.current === generation) { setCallFailureReason('technical_error'); await endCall(); }
    } finally { if (generationRef.current === generation) joiningRef.current = false; }
  }, [callClient, clearTimers, publishCall, joinAgoraChannel, endCall, finishCall, armGroupTimeout, armDirectJoinTimeout]);
  const checkForCalls = useCallback(async (recover = false): Promise<void> => {
    if (!userAddress || currentCallRef.current || !callChecksVisible()) return;
    const generation = generationRef.current;
    const pending = ringCheckRef.current;
    if (pending?.wallet === userAddress && pending.generation === generation) {
      // A ring may have been inserted after the running query took its snapshot.
      pending.recover ||= recover;
      return;
    }
    const request = { wallet: userAddress, generation, recover: false };
    ringCheckRef.current = request;
    try {
      const call = await simpleCallCheck(userAddress);
      if (!call || generationRef.current !== generation || currentCallRef.current || !callChecksVisible()) return;
      const age = Date.now() - new Date(call.created_at).getTime();
      if (!Number.isFinite(age) || age > 45_000) return;
      // "Who can call me": a one-to-one ring the setting doesn't take never
      // sounds, and the caller sees it end.
      if (!call.group_id && !(await takesCallFrom(call.caller_address))) {
        if (generationRef.current === generation && !currentCallRef.current) {
          await callClient.from('call_sessions').update({ status: 'ended' }).eq('id', call.id).eq('status', 'ringing');
        }
        return;
      }
      if (generationRef.current !== generation || currentCallRef.current || !callChecksVisible()) return;
      ++generationRef.current;
      // Start the alert before reporting delivery, without waiting for the call UI.
      const video = call.call_type === 'video' && !call.group_id;
      startCallRingtone(`📞 ${video ? _copy('calls.incomingVideo') : _copy('calls.incoming')}`);
      publishCall(call as CallSession); setIsMinimized(false); setIsIncoming(true);
      visualActivity.setCall(true, true);
      if (!call.group_id) {
        // Tell the caller this device has the call: their screen moves from
        // "Calling" to "Ringing". Also fetch the call credentials now, so
        // answering only has to join.
        void (async () => {
          try {
            const { error } = await callClient.from('call_sessions').update({ signaling_data: { delivered_at: new Date().toISOString() } })
              .eq('id', call.id).eq('status', 'ringing');
            if (error) console.warn('Call delivery note failed', error);
          } catch (error) { console.warn('Call delivery note failed', error); }
        })();
        const channel = `dm-call-${call.id}`;
        const request = requestCallToken(channel, null);
        request.catch(() => undefined);
        tokenPrefetchRef.current = { channel, request };
      }
      const ringGeneration = generationRef.current;
      callTimeoutRef.current = setTimeout(() => {
        if (generationRef.current === ringGeneration && !joiningRef.current) void finishCall('missed');
      }, Math.max(0, 45_000 - age));
    } finally {
      if (ringCheckRef.current === request) {
        ringCheckRef.current = null;
        if (request.recover && generationRef.current === generation) void checkRef.current();
      }
    }
  }, [userAddress, callClient, publishCall, finishCall, requestCallToken, _copy]);
  const checkRef = useRef(checkForCalls);
  checkRef.current = checkForCalls;
  const remoteClosedRef = useRef(remoteClosed);
  remoteClosedRef.current = remoteClosed;
  useEffect(() => {
    if (!userAddress) return;
    const channel = supabase.channel(`call:${userAddress.toLowerCase()}`, { config: { private: true } })
      .on('broadcast', { event: 'call' }, (message: { payload?: Pick<CallSession, 'id' | 'status'> }) => {
        const ping = message.payload;
        if (ping?.status === 'ringing') void checkRef.current(true);
        else if (ping?.status === 'ended' && currentCallRef.current?.id === ping.id) remoteClosedRef.current();
      }).subscribe(status => { if (status === 'SUBSCRIBED') void checkRef.current(); });
    const poll = () => { if (document.visibilityState !== 'hidden') void checkRef.current(); };
    const interval = setInterval(poll, 15_000);
    document.addEventListener('visibilitychange', poll);
    window.addEventListener('online', poll);
    poll();
    return () => {
      clearInterval(interval);
      document.removeEventListener('visibilitychange', poll);
      window.removeEventListener('online', poll);
      void supabase.removeChannel(channel);
    };
  }, [userAddress]);
  useEffect(() => {
    publishCall(null);
    dismissCallSummary();
    startedAtRef.current = null;
    joiningRef.current = false;
    setCallStartedAt(null); setIsCallActive(false); setIsIncoming(false); setIsConnecting(false);
    setIsCameraOff(false); setIsMinimized(false);
    return () => {
    generationRef.current += 1;
    clearTimers();
    const call = currentCallRef.current;
    currentCallRef.current = null;
    const media = mediaRef.current;
    mediaRef.current = null;
    localVideoTrack.current = null;
    visualActivity.setCall(false, false);
    void disposeMedia(media); void markEnded(call);
    };
  }, [userAddress, clearTimers, disposeMedia, markEnded, publishCall, dismissCallSummary]);
  useEffect(() => {
    const media = mediaRef.current;
    if (!media || media.closed || isMinimized) return;
    try { if (media.video && localVideoRef.current) media.video.play(localVideoRef.current); } catch {}
    try { if (media.remoteVideo && remoteVideoRef.current) media.remoteVideo.play(remoteVideoRef.current); } catch {}
    try { if (media.peerScreen && peerScreenNodeRef.current) media.peerScreen.play(peerScreenNodeRef.current, { fit: 'contain' }); } catch {}
    try { playGroupScreen(media, groupScreenNodeRef.current); } catch {}
  }, [mediaRevision, isCallActive, isConnecting, isMinimized]);
  const attachPeerScreen = useCallback((node: HTMLDivElement | null) => {
    peerScreenNodeRef.current = node;
    const media = mediaRef.current;
    if (node && media && !media.closed && media.peerScreen) { try { media.peerScreen.play(node, { fit: 'contain' }); } catch {} }
  }, []);
  const attachGroupScreen = useCallback((node: HTMLDivElement | null) => {
    groupScreenNodeRef.current = node;
    const media = mediaRef.current;
    if (node && media && !media.closed) { try { playGroupScreen(media, node); } catch {} }
  }, []);
  const stopScreenShare = useCallback(async (media: CallMedia) => {
    const screen = media.screen;
    const track = screen?.track;
    if (!screen || !track) return;
    screen.track = null;
    setIsSharingScreen(false);
    // A 1:1 screen client stays in the room (see lib/calls/screen-share): only the picture stops.
    try { await screen.client.unpublish(track); } catch {}
    try { track.close(); } catch {}
    // A group room has no "they hung up" to trip over, so the screen leaves with its picture.
    if (currentCallRef.current?.group_id && media.screen === screen) {
      media.screen = null;
      try { screen.client.removeAllListeners?.(); } catch {}
      try { await screen.client.leave(); } catch {}
    }
  }, []);
  const toggleScreenShare = useCallback(async () => {
    const media = mediaRef.current;
    const call = currentCallRef.current;
    if (!media || media.closed || !call || (!call.group_id && !isSessionId(call.id)) || !userAddress) return;
    if (media.screen?.track) { await stopScreenShare(media); return; }
    if (shareStartingRef.current) return;
    shareStartingRef.current = true;
    let track: any = null;
    try {
      const AgoraRTC = (await import('agora-rtc-sdk-ng')).default;
      const created: any = await AgoraRTC.createScreenVideoTrack({ encoderConfig: '1080p_2', optimizationMode: 'detail' }, 'disable');
      track = Array.isArray(created) ? created[0] : created;
      if (media.closed || mediaRef.current !== media) { try { track.close(); } catch {} return; }
      if (!media.screen) {
        const channelName = call.group_id ? groupCallChannel(call.group_id) : `dm-call-${call.id}`;
        const uid = callScreenUid(userAddress);
        const authToken = getAuthToken();
        const headers = authToken ? { 'x-dehub-token': authToken, 'x-wallet-address': userAddress.toLowerCase() } : undefined;
        const { data, error } = await supabase.functions.invoke('agora-token', {
          body: { channelName, role: 'publisher', uid }, ...(headers ? { headers } : {}),
        });
        if (error || data?.error || !data?.appId || !data?.token) throw new Error('Could not get screen share credentials');
        const client = AgoraRTC.createClient({ mode: 'rtc', codec: 'vp8' });
        media.screen = { client, track: null };
        await client.join(data.appId, channelName, data.token, uid);
      }
      if (media.closed || mediaRef.current !== media) { try { track.close(); } catch {} void media.screen?.client?.leave().catch(() => {}); return; }
      const shared = track;
      // The browser's own "Stop sharing" button.
      shared.on?.('track-ended', () => { if (media.screen?.track === shared) void stopScreenShare(media); });
      await media.screen!.client.publish(shared);
      media.screen!.track = shared;
      setIsSharingScreen(true);
    } catch (error: any) {
      try { if (track && media.screen?.track !== track) track.close(); } catch {}
      const cancelled = error?.code === 'PERMISSION_DENIED' || error?.name === 'NotAllowedError' || /Permission denied|NotAllowedError/i.test(String(error?.message ?? ''));
      if (!cancelled) {
        console.warn('Screen share failed', error);
        toast.error(_copy('calls.shareScreenFailed', { defaultValue: "Couldn't share your screen. Try again." }));
      }
    } finally {
      shareStartingRef.current = false;
    }
  }, [userAddress, stopScreenShare, _copy]);
  // Portal surfaces can mount after the publication effect has already run.
  const attachLocalVideo = useCallback((node: HTMLDivElement | null) => {
    (localVideoRef as React.MutableRefObject<HTMLDivElement | null>).current = node;
    const media = mediaRef.current;
    if (node && media && !media.closed) { try { media.video?.play(node); } catch {} }
  }, []);
  const groupVideoRefs = useRef<Map<number, (node: HTMLDivElement | null) => void>>(new Map());
  const groupVideoNodes = useRef<Map<number, HTMLDivElement>>(new Map());
  /** One stable ref callback per tile, so a re-render does not re-attach every camera. */
  const attachGroupVideo = useCallback((uid: number) => {
    let attach = groupVideoRefs.current.get(uid);
    if (!attach) {
      attach = (node: HTMLDivElement | null) => {
        if (!node) { groupVideoNodes.current.delete(uid); return; }
        groupVideoNodes.current.set(uid, node);
        const track = mediaRef.current?.remotes.get(uid)?.video;
        if (track && !mediaRef.current?.closed) { try { track.play(node); } catch {} }
      };
      groupVideoRefs.current.set(uid, attach);
    }
    return attach;
  }, []);
  useEffect(() => {
    if (!isCallActive) return;
    // A background tab can pause the video element without changing the RTC track.
    const resumeVideo = (node: HTMLDivElement | null) => {
      const video = node?.querySelector('video');
      if (video?.paused && !video.ended) void video.play().catch(() => {});
    };
    const resumeCallView = () => {
      const media = mediaRef.current;
      if (document.visibilityState !== 'visible' || !media || media.closed) return;
      if (media.video && !isCameraOff) resumeVideo(localVideoRef.current);
      if (media.remoteVideo) resumeVideo(remoteVideoRef.current);
      if (media.peerScreen) resumeVideo(peerScreenNodeRef.current);
      if (media.groupScreens?.size) resumeVideo(groupScreenNodeRef.current);
      groupVideoNodes.current.forEach((node, uid) => {
        if (media.remotes.get(uid)?.video) resumeVideo(node);
      });
    };
    document.addEventListener('visibilitychange', resumeCallView);
    return () => document.removeEventListener('visibilitychange', resumeCallView);
  }, [isCallActive, isCameraOff]);
  // A camera that comes on after its tile mounted.
  useEffect(() => {
    const media = mediaRef.current;
    if (!media || media.closed || isMinimized) return;
    for (const [uid, remote] of media.remotes) {
      const node = groupVideoNodes.current.get(uid);
      if (node && remote.video && !remote.video.isPlaying) { try { remote.video.play(node); } catch {} }
    }
  }, [mediaRevision, groupParticipants, isMinimized]);
  const attachRemoteVideo = useCallback((node: HTMLDivElement | null) => {
    (remoteVideoRef as React.MutableRefObject<HTMLDivElement | null>).current = node;
    const media = mediaRef.current;
    if (node && media && !media.closed) { try { media.remoteVideo?.play(node); } catch {} }
  }, []);

  const setCallBackground = useCallback((id: CallBackgroundId, photo?: string | null) => {
    const nextPhoto = id === 'photo' ? photo ?? loadCallBackgroundPhoto() : null;
    callBackgroundRef.current = { id: id === 'photo' && !nextPhoto ? 'blur' : id, photo: nextPhoto };
    const saved = callBackgroundRef.current!.id;
    setCallBackgroundState(saved);
    saveCallBackground(saved);
    const media = mediaRef.current;
    if (media && !media.closed && media.video) void applyEffects(media);
  }, [applyEffects]);
  const setCallFaceFilter = useCallback((id: FaceFilterId) => {
    callFaceFilterRef.current = id;
    callMadeLookRef.current = null;
    setCallMadeFilterState(null);
    setCallFaceFilterState(id);
    saveCallFaceFilter(id);
    const media = mediaRef.current;
    if (media && !media.closed && media.video) void applyEffects(media);
  }, [applyEffects]);
  const setCallMadeFilter = useCallback((filter: MadeFilter | null) => {
    const run = async () => {
      let look: StageLook | null = null;
      if (filter) {
        const frame = filter.frameUrl ? await loadFrameImage(filter.frameUrl) : null;
        look = {
          css: lookCss(filter.look),
          paint: hasOverlay(filter) ? (ctx, w, h) => drawFilterOverlay(ctx, filter, frame, w, h) : undefined,
        };
        void countFilterUse(filter.id).catch(() => undefined);
      }
      callMadeLookRef.current = look;
      callFaceFilterRef.current = filter ? filter.face : 'none';
      setCallFaceFilterState(filter ? filter.face : 'none');
      setCallMadeFilterState(filter);
      const media = mediaRef.current;
      if (media && !media.closed && media.video) void applyEffects(media);
    };
    void run();
  }, [applyEffects]);
  const toggleMute = useCallback(() => {
    const media = mediaRef.current;
    // Muted by a moderator: the mic stays off until one of them unmutes you.
    if (modMutedRef.current) {
      toast(_copy('calls.mutedByMod', { defaultValue: 'A moderator muted you' }), {
        description: _copy('calls.mutedByModHint', { defaultValue: 'You can talk again once a moderator unmutes you.' }),
      });
      return;
    }
    if (!currentCallRef.current) return;
    const muted = !mutedRef.current;
    setIsMuted(muted);
    if (media?.audioReady) {
      void media.audio.setMuted(muted).catch((error: unknown) => {
        if (mediaRef.current !== media || mutedRef.current !== muted || modMutedRef.current) return;
        setIsMuted(!muted);
        console.warn('Could not change call microphone state', error);
      });
    }
  }, [_copy, setIsMuted]);
  const setPlaybackDevice = useCallback(async (deviceId: string) => {
    const generation = generationRef.current;
    if (!currentCallRef.current || currentCallRef.current.group_id) return false;
    const track = mediaRef.current?.remoteAudio;
    try {
      if (track) await track.setPlaybackDevice(deviceId || 'default');
    } catch {
      return false;
    }
    if (generation !== generationRef.current) return false;
    playbackDeviceRef.current = deviceId;
    setPlaybackDeviceState(deviceId);
    return true;
  }, []);
  /** A moderator mutes, unmutes or removes someone in this group call. */
  const moderateGroupMember = useCallback(async (wallet: string, action: CallModAction) => {
    const media = mediaRef.current;
    const groupId = currentCallRef.current?.group_id;
    if (!media || !groupId) return false;
    try {
      await moderateCall(groupId, wallet.toLowerCase(), action);
    } catch (error) {
      toast.error((error instanceof Error && error.message) || _copy('calls.modFailed', { defaultValue: "Couldn't do that. Try again." }));
      return false;
    }
    // Tell everyone in the room to read the list again.
    try { void media.presence?.channel.send({ type: 'broadcast', event: 'mod', payload: { target: wallet.toLowerCase(), action } }); } catch { /* channel gone */ }
    refreshModeration(media, groupId);
    return true;
  }, [_copy, refreshModeration]);
  const toggleCamera = useCallback(async () => {
    const media = mediaRef.current;
    if (!media || media.closed) return;
    const live = currentCallRef.current;
    const on = !media.video || media.camOn === false;
    // A group call with every camera slot taken: say why instead of doing nothing.
    if (on && media.announce && camerasFullRef.current) {
      toast(_copy('calls.camerasFull', { defaultValue: 'Cameras full' }), {
        description: _copy('calls.camerasFullHint', { defaultValue: 'You can turn yours on when someone turns theirs off.' }),
      });
      return;
    }
    const delayedCamera = live?.group_id && live.call_type === 'video' && media.audioReady && startCameraOffRef.current;
    if (!media.video && live && (!live.group_id || delayedCamera)) {
      // A camera-off room join and a direct audio call both need their first camera track.
      try {
        const AgoraRTC = (await import('agora-rtc-sdk-ng')).default;
        if (mediaRef.current !== media || media.closed || media.video || (delayedCamera && camerasFullRef.current)) return;
        const video = await AgoraRTC.createCameraVideoTrack();
        if (mediaRef.current !== media || media.closed || media.video || (delayedCamera && camerasFullRef.current)) { video.close(); return; }
        media.video = video;
        localVideoTrack.current = video;
        media.camOn = true;
        setIsCameraOff(false);
        // Joined already: publish now. Otherwise the join publishes it with the microphone.
        if (media.audioReady) {
          if (callBackgroundRef.current?.id !== 'none' || (delayedCamera && (callFaceFilterRef.current !== 'none' || callMadeLookRef.current))) {
            await applyEffects(media);
            if (mediaRef.current !== media || media.closed || media.video !== video) return;
          }
          try {
            if (delayedCamera && camerasFullRef.current) throw new Error('Camera slots full');
            await media.client.publish([video]);
          } catch (error) {
            if (delayedCamera && media.video === video && !media.closed) {
              stopCameraEffects(media);
              video.close();
              media.video = localVideoTrack.current = null;
              media.camOn = false;
              setIsCameraOff(true);
            }
            throw error;
          }
          if (media.closed || mediaRef.current !== media) return;
          media.announce?.();
        }
        const now = currentCallRef.current;
        if (now && now.call_type === 'audio' && !now.group_id) publishCall({ ...now, call_type: 'video' });
        setMediaRevision(revision => revision + 1);
      } catch (error) {
        console.warn('Camera start failed', error);
        if (!media.closed && !camerasFullRef.current) toast(_copy('dm.videoNoteNoCamera', { defaultValue: "Couldn't use your camera" }));
      }
      return;
    }
    const video = media.video;
    if (!video) return;
    media.camOn = on;
    setIsCameraOff(!on);
    void video.setMuted(!on);
    media.announce?.();
  }, [_copy, publishCall, applyEffects]);
  const switchCamera = useCallback(async () => {
    const media = mediaRef.current;
    const video = media?.video;
    if (!media || !video) return;
    try {
      const devices = (await navigator.mediaDevices.enumerateDevices()).filter(device => device.kind === 'videoinput');
      if (mediaRef.current?.video !== video || devices.length < 2) return;
      // With a background on, the track is sending the effect's canvas: hand
      // the camera back first, flip it, then put the effect on the new one.
      await media.fxQueue;
      const fx = media.fx;
      if (fx) {
        media.fx = null;
        try { await video.replaceTrack(fx.raw, false); } catch {}
        fx.face?.stop();
        fx.bg?.stop();
      }
      const label = fx?.raw.label ?? video.getTrackLabel?.() ?? '';
      await video.setDevice((devices.find(device => device.label !== label) ?? devices[0]).deviceId);
      if (fx && !media.closed) void applyEffects(media);
    } catch (error) { console.warn('Camera switch failed', error); }
  }, [applyEffects]);
  const minimizeCall = useCallback(() => setIsMinimized(true), []);
  const maximizeCall = useCallback(() => setIsMinimized(false), []);
  const clearCallFailure = useCallback(() => { setCallFailureReason(null); setIsUserOffline(false); }, []);
  const debugCallState = useCallback(() => { console.log('Call state', currentCallRef.current); if (userAddress) void debugAllCalls(userAddress); }, [userAddress]);
  const peerAddress = currentCall
    ? currentCall.caller_address.toLowerCase() === userAddress?.toLowerCase()
      ? currentCall.recipient_address : currentCall.caller_address : '';
  const isRinging = !!currentCall && isConnecting && !isCallActive && currentCall.status === 'ringing'
    && currentCall.caller_address.toLowerCase() === userAddress?.toLowerCase();
  const peerReachedNow = isRinging && !currentCall?.group_id && peerReached;
  const isGroupCall = !!currentCall?.group_id;
  const captionRoom = !currentCall || !isCallActive
    ? null
    : currentCall.group_id ? groupCallChannel(currentCall.group_id) : isSessionId(currentCall.id) ? `dm-call-${currentCall.id}` : null;
  const captionSpeakers = useMemo(() => {
    if (!currentCall) return [];
    const wallets = currentCall.group_id
      ? [userAddress ?? '', ...groupParticipants.map(p => p.wallet ?? '')]
      : [currentCall.caller_address, currentCall.recipient_address];
    return [...new Set(wallets.map(w => w.toLowerCase()).filter(Boolean))];
  }, [currentCall, groupParticipants, userAddress]);
  const readGroupLevels = useCallback((): Map<number, number> => {
    const levels = new Map<number, number>();
    const media = mediaRef.current;
    if (!media || media.closed) return levels;
    try { if (media.audio && !media.audio.muted && media.audio.enabled !== false) levels.set(0, Number(media.audio.getVolumeLevel?.()) || 0); } catch { /* track gone */ }
    for (const [uid, remote] of media.remotes) {
      try { if (remote.audio) levels.set(uid, Number(remote.audio.getVolumeLevel?.()) || 0); } catch { /* track gone */ }
    }
    return levels;
  }, []);
  const getMicStream = useCallback((): MediaStream | null => {
    const track = mediaRef.current?.audio?.getMediaStreamTrack?.();
    return track ? new MediaStream([track]) : null;
  }, []);
  const setCallVolume = useCallback((volume: number) => {
    const media = mediaRef.current;
    callVolumeRef.current = volume;
    if (!media) return;
    for (const track of [media.remoteAudio, ...[...media.remotes.values()].filter(r => !r.silenced).map(r => r.audio)]) {
      try { track?.setVolume?.(volume); } catch { /* track already gone */ }
    }
  }, []);
  const screenShareAvailable = isCallActive && !!currentCall && (!!currentCall.group_id || isSessionId(currentCall.id)) && canShareScreen();
  return useMemo(() => ({
    isSharingScreen, peerScreenOn, screenShareAvailable, toggleScreenShare, attachPeerScreen, groupScreen, attachGroupScreen,
    captionRoom, captionSpeakers, getMicStream, setCallVolume,
    isGroupCall, groupParticipants, selfSpeaking, groupCamerasFull, attachGroupVideo, readGroupLevels, startGroupCall, joinGroupCall,
    groupModeration, modMuted, moderateGroupMember,
    isRinging, peerReached: peerReachedNow, isReconnecting, callSummary, dismissCallSummary,
    isCallActive, isIncoming, currentCall, isConnecting, isMuted, isCameraOff, isUserOffline, callFailureReason,
    clearCallFailure, isMinimized, minimizeCall, maximizeCall, callStartedAt, mediaRevision, peerAddress, localVideoRef, remoteVideoRef,
    attachLocalVideo, attachRemoteVideo, remoteAudioRef, playbackDevice, setPlaybackDevice, startCall, endCall, acceptCall, rejectCall: endCall, toggleMute, toggleCamera, switchCamera,
    localVideoTrack, debugCallState, checkForCalls, setCallMessageHandler,
    callBackground, callBackgroundBusy, setCallBackground, callFaceFilter, setCallFaceFilter, callMadeFilter, setCallMadeFilter,
  }), [isSharingScreen, peerScreenOn, screenShareAvailable, toggleScreenShare, attachPeerScreen, groupScreen, attachGroupScreen, callBackground, callBackgroundBusy, setCallBackground, callFaceFilter, setCallFaceFilter, callMadeFilter, setCallMadeFilter, captionRoom, captionSpeakers, getMicStream, setCallVolume, isGroupCall, groupParticipants, selfSpeaking, groupCamerasFull, attachGroupVideo, readGroupLevels, startGroupCall, joinGroupCall,
    groupModeration, modMuted, moderateGroupMember,
    isRinging, peerReachedNow, isReconnecting, callSummary, dismissCallSummary, isCallActive, isIncoming, currentCall, isConnecting, isMuted, isCameraOff, isUserOffline, callFailureReason,
    clearCallFailure, isMinimized, minimizeCall, maximizeCall, callStartedAt, mediaRevision, peerAddress, startCall, endCall, acceptCall,
    attachLocalVideo, attachRemoteVideo, playbackDevice, setPlaybackDevice, toggleMute, toggleCamera, switchCamera, debugCallState, checkForCalls, setCallMessageHandler]);
};
