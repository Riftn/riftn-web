import { LiveDot } from '@/components/app/live/LiveDot';
import { fetchStageRecordings, hasStageRecording } from '@/lib/stage-recordings';
import { AppState } from '@/components/app/AppState';
import { useTranslation as _useCopy } from 'react-i18next';
import i18n from '@/i18n';
import { formatRelativeTime } from '@/i18n/date-locale';
import { useSurfaceDraft } from '@/hooks/use-surface-draft';
import { spanText } from '@/lib/short-span';
/**
 * AudioSpacesModal body — Twitter Spaces-like audio rooms (Stages)
 *
 * The sheet itself, split out of `AudioSpacesModal` so the app shell can mount a
 * gate instead of all this. Nothing here is on the boot path: it is reached only
 * through `React.lazy`, and only once a stage is open or the sheet is asked for.
 * Keep it that way — a static import of this file from anywhere the shell
 * reaches puts ~250 KB back in front of first paint, silently, and the entry
 * bundle guard will not catch it because no single dependency is heavy.
 *
 * Uses StageContext so stage persists while browsing the app.
 * Features:
 * - Create / browse / join stages
 * - Invite links
 * - Add speakers directly
 * - Reactions & Soundboard
 * - Minimize to floating StageMiniPlayer
 */

import { BrandIcon } from '@/components/app/war/WarHudIcon';
import { useState, useEffect, useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Hand, Gem, ChevronLeft, Loader2, Minimize2, PictureInPicture2, Clock, FileText, ScreenShare, ScreenShareOff, Crown } from "lucide-react";
import MicOff from "@/components/ui/cut-icons/mic-off";
import Users from "@/components/ui/cut-icons/communities";
import Link from "@/components/ui/cut-icons/link";
import UserPlus from "@/components/ui/cut-icons/add-account";
import Trash2 from "@/components/ui/cut-icons/delete";

import Mic from "@/components/ui/cut-icons/mic";
import X from "@/components/ui/cut-icons/close";
import Bell from "@/components/ui/cut-icons/alerts";
import Play from "@/components/ui/cut-icons/play";
import Pause from "@/components/ui/cut-icons/pause";

import { StageTranscriptDrawer } from './StageTranscriptDrawer';
import { useMediaQuery } from '@/hooks/use-media-query';
import { formatCount } from '@/lib/format-count';
import { useStageConfirm } from './StageConfirm';
import { StageRecordingLanguage } from '../stages/StageRecordingLanguage';
import { StageScreenShare } from './StageScreenShare';
import { Drawer, DrawerContent, DrawerHeader, DrawerTitle } from '@/components/ui/drawer';
import { LiquidGlassBubble2 } from '@/components/ui/liquid-glass-bubble-2';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { ScrollArea } from '@/components/ui/scroll-area';
import { cn } from '@/lib/utils';
import { useLiveSpacesFailed, useSpacesLoading, useStage, useStageSpeaking } from '@/contexts/StageContext';
import { PageRowsLoading } from '@/components/app/page-kit/PageRowsLoading';
import { useAuth } from '@/contexts/AuthContext';
import stagesMicIcon from '@/assets/icons/stages-mic-icon.webp';
import { StageSoundboard } from './StageSoundboard';
import { ListenerTimer } from '@/lib/listener-timer';
import { StageRadioPanel } from './StageRadioPanel';
import { StageRadioNowPlaying } from './StageRadioNowPlaying';
import { StageTTS } from './StageTTS';
import { VoiceEffectSelector } from '@/components/app/stages/VoiceEffectSelector';
import { StageAvatar } from '@/components/app/stages/StageAvatar';
import { ScheduleStagePanel } from '@/components/app/stages/ScheduleStagePanel';
import { StaticWaveform } from '@/components/app/audio/StaticWaveform';
import { TipModalLazy } from '@/components/app/modals/TipModalLazy';
import { StageRateButton } from '@/components/app/stages/StageRateButton';
import { LiveWaveform } from '@/components/app/audio/LiveWaveform';
import { StageReactions, type AvatarReactions } from './StageReactions';
import { HostGiftEffects } from '@/components/app/live/HostGiftEffects';
import { StageChat } from './StageChat';
import { StageSynthLoops, stageSynthInks } from './StageSynthLoops';
import { StageCrowdEnergy } from './StageCrowdEnergy';
import { StageCaptionsButton, StageCaptionsOverlay } from './StageCaptions';
import { dubVoiceConsentGiven, setDubVoiceConsent } from '@/lib/stage-dub-voice';
import { StageVoiceSetup } from './StageVoiceSetup';
import { fetchVoiceCloneStatus, releaseStageVoice } from '@/lib/stage-voice-clone';
import {
  closeStagePopout,
  popOutStageRecording,
  seekStageRecording,
  stopStageRecording,
  toggleStageRecording,
  useStagePlayback,
} from '@/lib/stage-playback';
import { buildAvatarUrl, buildAvatarCdnFallbackUrl } from '@/lib/media-url';
import { useStagePreAudience, type StageReminderFace } from '@/hooks/use-stage-reminders';
import { dehubLinkFor } from '@/lib/dehub-links';
import { BadgedName } from '@/components/app/BadgedName';
import type { AudioSpace, SpaceParticipant, RaiseHandRequest } from '@/types/audio-spaces.types';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import { useBookBoost, useSuperpowers } from '@/hooks/use-superpowers';
import { deleteStageRecordings } from '@/lib/stage-recording-delete';
import { viewerShareUrl } from '@/lib/share-url';
import { trackShare } from '@/lib/analytics';

import { StageEntryControls } from './StageEntryControls';
import { LoadFailed } from '@/components/app/LoadFailed';

type View = 'browse' | 'create' | 'live' | 'voice';

export function AudioSpacesModalBody() {
  const { t: _copy } = _useCopy();
  const { t } = useTranslation();
  const { isAuthenticated, walletAddress, user } = useAuth();
  const queryClient = useQueryClient();
  const {
    liveSpaces,
    currentSpace,
    refreshSpaces,
    participants,
    handRequests,
    isLoading,
    isMuted,
    myRole,
    hasRaisedHand,
    isModalOpen,
    openModal,
    closeModal,
    initialModalView,
    createSpace,
    joinSpace,
    leaveSpace,
    endSpace,
    endStageById,
    toggleMute,
    raiseHand,
    lowerHand,
    approveSpeaker,
    declineHand,
    removeSpeaker,
    inviteSpeaker,
    voiceEffect,
    setVoiceEffect,
    screenShare,
    isScreenSharing,
    canScreenShare,
    startScreenShare,
    stopScreenShare,
  } = useStage();

  const [view, setView] = useState<View>(initialModalView);
  const [title, setTitle] = useSurfaceDraft("components/app/spaces/AudioSpacesModalBody.tsx:title", '');
  // A radio show: the same room, music first, listed in Explore's Radio row.
  const [radioShow, setRadioShow] = useState(false);
  const [description, setDescription] = useSurfaceDraft("components/app/spaces/AudioSpacesModalBody.tsx:description", '');
  const [createMode, setCreateMode] = useState<'now' | 'later'>('now');
  // Off until they ask for it, and asking for it means going through the
  // voice setup step — recording a sample and paying for the clone. This is
  // not a preference that can be flipped on someone's behalf: it costs money
  // and it makes a permanent copy of their voice.
  //
  // localStorage only seeds the box so it does not flicker; the server is the
  // authority (custom_voices.is_stage_voice) and corrects it a moment later.
  // Without that, signing in on another wallet would show a ticked box for a
  // voice that account does not have, and the host would go live believing
  // they were being dubbed as themselves.
  const [dubVoice, setDubVoice] = useState(() => dubVoiceConsentGiven());
  const [tipSpaceId, setTipSpaceId] = useState<string | null>(null);
  const [avatarReactions, setAvatarReactions] = useState<AvatarReactions>({});
  // The room's people list folds behind the face-pile chip so the chat gets the screen.
  const [showPeople, setShowPeople] = useState(false);
  // The recording player is app-wide now (lib/stage-playback), so this modal
  // reads its state rather than owning it.
  const {
    spaceId: playingStageId,
    title: playingStageTitle,
    paused: playbackPaused,
    popout: playbackPopout,
    volume: playbackVolume,
    progress: playbackProgress,
    timeLeft: playbackTimeLeft,
  } = useStagePlayback();
  const [transcriptStage, setTranscriptStage] = useState<AudioSpace | null>(null);

  const listsLoading = useSpacesLoading();
  const liveFailed = useLiveSpacesFailed();

  // Fetch past (ended) stages for browse view
  const { data: pastStages = [] } = useQuery({
    queryKey: ['past-stages'],
    queryFn: () => fetchStageRecordings(),
    select: (stages: AudioSpace[]) => stages.filter(hasStageRecording),
    enabled: isModalOpen && !currentSpace,
    staleTime: 30_000,
  });

  useEffect(() => {
    if (isModalOpen) {
      if (currentSpace) {
        setView('live');
      } else if (initialModalView === 'live' && isLoading) {
        // A direct "join this stage" open (clicked from a feed card) — the
        // join is still in flight, so hold the live view instead of falling
        // through to the browse list below. Without this, opening straight
        // into a stage flashed the full stage list and its Start Stage button
        // for the moment before the join resolved.
        setView('live');
      } else {
        // A 'live' view with no room and no join in flight renders nothing at
        // all — that branch is gated on `currentSpace` — which is how a stage
        // ending, or a failed join, used to leave an empty black sheet sitting
        // over the page. The stage list is always something to fall back to.
        setView(initialModalView === 'live' ? 'browse' : initialModalView);
      }
    }
  }, [isModalOpen, initialModalView, currentSpace, isLoading]);

  useEffect(() => {
    if (currentSpace && isModalOpen) {
      setView('live');
    }
  }, [currentSpace, isModalOpen]);

  // Whether this wallet's voice is actually switched on for dubbing. Asked
  // when the go-live form opens, because the answer lives on the account and
  // not in this browser: a host who set it up on their phone, or who signed
  // in as a different wallet, must see the truth rather than the last thing
  // this device remembered.
  useEffect(() => {
    if (view !== 'create' || !walletAddress) return;
    let cancelled = false;
    (async () => {
      const status = await fetchVoiceCloneStatus(walletAddress);
      if (cancelled || !status) return;
      setDubVoice(status.enabled);
      setDubVoiceConsent(status.enabled);
    })();
    return () => { cancelled = true; };
  }, [view, walletAddress]);

  // ─── Handlers ─────────────────────────────────────────────────────────────

  /** Ending a stage is one-way, so it is asked once, in the app's own dialog. */
  const { ask: askFirst, dialog: confirmDialog } = useStageConfirm('room');

  const handleMinimize = () => {
    closeModal();
  };

  const handleClose = () => {
    // A recording played from this drawer and not popped out loses its only
    // control when the drawer shuts, so it stops with it. Pop it out first and
    // it keeps going in the corner, which is the point of that button.
    if (playingStageId && !playbackPopout) stopStageRecording();
    if (currentSpace) {
      closeModal();
    } else {
      setView('browse');
      closeModal();
    }
  };

  const handleCreate = async () => {
    if (!title.trim()) return;
    const space = await createSpace(title.trim(), description.trim() || undefined, undefined, { radio: radioShow });
    if (space) {
      setTitle.complete(title, '');
      setDescription.complete(description, '');
    }
  };

  const handleJoin = async (spaceId: string) => {
    const joined = await joinSpace(spaceId);
    // One listen per person per stage: a join that failed is not a listen,
    // and neither is coming back to a room already counted.
    if (!joined || countedListens.has(spaceId)) return;
    countedListens.add(spaceId);
    supabase.rpc('increment_stage_listens', { p_space_id: spaceId }).then(() => {});
  };

  /**
   * Close a room you host without being inside it. Same escape hatch as the
   * one on /stages: the in-room End button is unreachable when the stage is
   * one you could never connect to in the first place.
   */
  const handleEndFromList = (space: AudioSpace) => {
    askFirst({
      title: t('stages.endStage'),
      text: _copy("copy.2996d70c40ce", { defaultValue: "End \"{{value1}}\"? It comes off the air for everyone.", value1: space.title }),
      confirmLabel: t('stages.endStage'),
      run: () => { void endStageById(space.id); },
    });
  };

  const handleEndOrLeave = () => {
    if (myRole === 'host') {
      askFirst({
        title: t('stages.endStage'),
        text: t('stages.endForEveryone'),
        confirmLabel: t('stages.endStage'),
        run: () => { endSpace(); setView('browse'); },
      });
    } else if (myRole === 'speaker') {
      // A speaker who leaves gives the seat up; a listener loses nothing and
      // is never asked.
      askFirst({
        title: _copy("copy.3e06692d4a86", { defaultValue: "Leave the stage?" }),
        text: _copy("copy.d189c278dc02", { defaultValue: "You give up your speaker seat. To speak again you raise your hand and wait for the host." }),
        confirmLabel: t('stages.leaveStage'),
        run: () => { leaveSpace(); setView('browse'); },
      });
    } else {
      leaveSpace();
      setView('browse');
    }
  };

  /**
   * Spend a Front Row on the stage being hosted right now.
   *
   * The button is shown only to a host holding the power, but the server is
   * still the authority: it re-reads the stage out of Supabase and refuses one
   * that has ended or that the caller does not host.
   */
  // Front Row is the Blue Whale rung: the stage you host tops the rail.
  // `status.powers` decides whether this account has it — the badge the
  // client draws from a live wallet read deliberately over-reports.
  const { data: superpowerStatus } = useSuperpowers(!!currentSpace);
  const bookFrontRow = useBookBoost();
  const canFrontRow =
    myRole === 'host' &&
    !!currentSpace?.id &&
    !!superpowerStatus?.powers.some(p => p.key === 'front_row' && p.unlocked && p.available) &&
    (superpowerStatus?.boostsLeft ?? 0) > 0;

  const handleFrontRow = () => {
    if (!currentSpace?.id) return;
    bookFrontRow.mutate(
      { tokenId: 0, power: 'front_row', stageId: currentSpace.id },
      {
        onSuccess: booking =>
          toast.success(_copy("copy.110c1dbce04d", { count: booking.minutes, defaultValue: "Front row for {{count}} minutes" })),
        // The server writes these for a person to read.
        onError: (error: any) => toast.error(error?.message || t('stages.frontRowFailed')),
      },
    );
  };

  const handleCopyInviteLink = () => {
    if (!currentSpace) return;
    const url = viewerShareUrl(dehubLinkFor.stage(currentSpace));
    trackShare('copy_link', { kind: 'stage' });
    navigator.clipboard.writeText(url).then(() => {
      toast.success(t('stages.inviteLinkCopied'));
    }).catch(() => {
      toast.info(_copy("copy.cbf6f8f402b2", { defaultValue: "Share this link: {{value1}}", value1: url }));
    });
  };

  // Playback lives in lib/stage-playback, shared with the feed's "Listen back"
  // chip and the Recorded tab, and drawn by the app-wide
  // StageRecordingMiniPlayer. This modal used to carry a full copy of it —
  // element, analyser, RAF pump, and a second floating player of its own.
  const seekPastStage = useCallback((space: AudioSpace, position: number) => {
    seekStageRecording(space, position);
  }, []);

  const togglePastStagePlay = useCallback((space: AudioSpace) => {
    toggleStageRecording(space);
  }, []);

  // ─── Derived ──────────────────────────────────────────────────────────────

  const speakers = participants.filter(p => p.role === 'host' || p.role === 'speaker');
  const listeners = participants.filter(p => p.role === 'listener');
  // The hero seat: the host while they are on stage, else the first speaker.
  const featuredSpeaker = speakers.find(p => p.role === 'host') ?? speakers[0];
  const otherSpeakers = speakers.filter(p => p !== featuredSpeaker);
  const wideRoom = useMediaQuery('(min-width: 1024px)');
  const raisedHands = new Set(handRequests.map((request) => request.wallet_address.toLowerCase()));
  const heroAvatar = wideRoom ? 150 : 108;
  const heroCanvasW = Math.round(heroAvatar * 2.5);
  const heroCanvasH = Math.round(heroAvatar * 2.4);
  const stageInk = stageSynthInks(typeof document !== 'undefined' ? document.documentElement.dataset.theme : null)[0];
  const stageHostAvatar = currentSpace?.host_wallet_address
    ? buildAvatarUrl(currentSpace.host_wallet_address, currentSpace.host_avatar ?? undefined)
    : undefined;

  // Everyone who set a reminder and hasn't walked in yet, shown in the crowd
  // behind the real listeners so a room that just opened isn't visibly empty.
  const { waiting, waitingTotal, overflow } = useStagePreAudience(
    currentSpace?.id,
    participants.map((p) => p.wallet_address),
  );

  return (
    <>
    <Drawer open={isModalOpen} onOpenChange={(open) => !open && handleClose()}>
      {/* Browse, schedule and go-live-now are ordinary panels, so they take the
          middle column like every other sheet. The live view is the exception
          and stays full width: it is the host's console — mute, speaker grid,
          hand-raise queue, screen share, soundboard, radio, TTS, captions — and
          those controls need the room. `currentSpace` is the same flag the live
          branch below renders on, so the width can never disagree with the view. */}
      <DrawerContent column={!currentSpace} data-keep-dark={currentSpace ? '' : undefined} data-on-media={currentSpace ? '' : undefined} className="bg-black/60 backdrop-blur-[24px] backdrop-saturate-[180%] border-white/10 max-h-[90dvh] flex flex-col">
        {!currentSpace ? (
          <DrawerHeader className="p-3 pb-1">
            <div className="flex items-center justify-between">
              <DrawerTitle className="text-white flex items-center gap-2">
                <>
                  <BrandIcon src={stagesMicIcon} alt="" className="w-7 h-7 object-contain" />{_copy("copy.3a17aa4e4abb", { defaultValue: "Stages" })}</>
              </DrawerTitle>
              <div className="flex items-center gap-1">
                <Button variant="ghost" size="icon" onClick={handleClose} className="rounded-xl text-white hover:bg-white/10">
                  <X className="w-5 h-5" />
                </Button>
              </div>
            </div>
          </DrawerHeader>
        ) : (
          <div className="shrink-0 flex items-center justify-between gap-2 px-3 pt-3 pb-1">
            <button
              type="button"
              onClick={() => setShowPeople(v => !v)}
              aria-expanded={showPeople}
              title={_copy("copy.bdf7c3345a42", { defaultValue: "Listeners ({{value1}})", value1: formatCount(listeners.length) })}
              className="flex items-center gap-2 h-10 pl-1.5 pr-3 rounded-full bg-black/35 border border-white/10 backdrop-blur-xl text-white [@media(hover:hover)]:hover:bg-black/50 transition-colors"
            >
              <span className="flex">
                {listeners.slice(0, 3).map((l, i) => (
                  <StageAvatar
                    key={l.id}
                    address={l.wallet_address}
                    avatar={l.avatar}
                    name={l.username}
                    size={26}
                    className={cn('w-[26px] h-[26px] rounded-full border-2 border-black bg-white/10 text-[10px]', i > 0 && '-ml-2')}
                  />
                ))}
                {listeners.length === 0 && <Users className="w-4 h-4 mx-1 text-white/70" />}
              </span>
              <span className="text-[13px] font-bold tabular-nums">{formatCount(listeners.length)}</span>
            </button>
            <div className="flex items-center gap-1">
            {/*
              Front Row, offered to the host of a live stage and nobody else —
              which is also the only account the server will accept one from.
              Here rather than on the SuperPowers page because a stage is a
              live thing: the moment worth buying the top of the rail is while
              the room is running, not from a settings screen afterwards.
            */}
            {canFrontRow && (
              <Button
                variant="ghost"
                size="icon"
                onClick={handleFrontRow}
                disabled={bookFrontRow.isPending}
                className="rounded-xl text-white/60 hover:text-white hover:bg-white/10"
                title={t('stages.frontRowTitle')}
              >
                <Crown className="w-4 h-4" />
              </Button>
            )}
            <Button
              variant="ghost"
              size="icon"
              onClick={handleCopyInviteLink}
              className="rounded-xl text-white/60 hover:text-white hover:bg-white/10"
              title={t('stages.shareInviteLink')}
            >
              <Link className="w-4 h-4" />
            </Button>
            <Button
              variant="ghost"
              size="icon"
              onClick={handleMinimize}
              className="rounded-xl text-white/60 hover:text-white hover:bg-white/10"
              title={t('stages.minimizeKeepsRunning')}
            >
              <Minimize2 className="w-4 h-4" />
            </Button>
            <Button variant="ghost" size="icon" onClick={handleClose} className="rounded-xl text-white hover:bg-white/10">
              <X className="w-5 h-5" />
            </Button>
            </div>
          </div>
        )}

        <div className={cn("flex-1 overflow-y-auto p-4", currentSpace && "pt-2")}>

          {/* ── Browse View ─────────────────────────────────────────────── */}
           {view === 'browse' && !currentSpace && (
            <div className="space-y-4">
              <div className="space-y-2">
                {liveSpaces.length === 0 && listsLoading ? (
                  <PageRowsLoading rows={3} />
                ) : liveSpaces.length === 0 && liveFailed ? (
                  <LoadFailed icon="stages" onRetry={refreshSpaces} size="drawer" />
                ) : liveSpaces.length === 0 ? (
                  <AppState icon="stages" size="drawer" title={t('stages.noStages')} />
                ) : (
                  <div className="space-y-2">
                    {liveSpaces.map((space) => (
                      <StageCard
                        key={space.id}
                        space={space}
                        onJoin={() => handleJoin(space.id)}
                        onEnd={
                          walletAddress &&
                          space.host_wallet_address?.toLowerCase() === walletAddress.toLowerCase() &&
                          currentSpace?.id !== space.id
                            ? () => handleEndFromList(space)
                            : undefined
                        }
                        isLoading={isLoading}
                      />
                    ))}
                  </div>
                )}
              </div>

              {isAuthenticated && (
                <LiquidGlassBubble2
                  label={t('stages.startStage')}
                  icon={<Mic className="w-4 h-4" />}
                  onClick={() => setView('create')}
                  width="100%"
                  height="42px"
                />
              )}

              {/* Past Stages */}
              {pastStages.length > 0 && (
                <div className="space-y-2">
                  <h3 className="text-sm font-medium text-white/60">{t('stages.pastStages')}</h3>
                  <div className="divide-y divide-white/10">
                    {pastStages.map((space) => (
                      <div
                        key={space.id}
                        className="flex flex-col gap-3 py-3 sm:flex-row sm:items-center"
                      >
                        <div className="flex items-center gap-3 shrink-0 min-w-0 sm:max-w-[380px]">
                          <button
                            type="button"
                            onClick={() => togglePastStagePlay(space)}
                            className={cn(
                              "shrink-0 w-10 h-10 rounded-xl flex items-center justify-center transition-all",
                              playingStageId === space.id
                                ? "bg-white/20 text-white"
                                : space.recording_url
                                  ? "bg-white/10 hover:bg-white/20 text-white"
                                  : "bg-white/5 text-white/20"
                            )}
                          >
                            {playingStageId === space.id && !playbackPaused ? (
                              <Pause className="w-3.5 h-3.5" fill="currentColor" />
                            ) : (
                              <Play className="w-4 h-4 ml-0.5" fill="currentColor" />
                            )}
                          </button>
                          <div className="flex-1 min-w-0">
                            <h4 className="font-medium text-white text-sm truncate">{space.title}</h4>
                            <div className="flex items-center gap-3 mt-1 text-xs text-white/40 whitespace-nowrap">
                              <span className="flex items-center gap-1">
                                <StageAvatar
                                  address={space.host_wallet_address}
                                  avatar={space.host_avatar}
                                  name={space.host_username}
                                  size={16}
                                  className="w-4 h-4 rounded-md text-[8px]"
                                />
                                <BadgedName address={space.host_wallet_address} lookupId={space.host_username || space.host_wallet_address}>
                                  @{space.host_username || t('stages.anonymous')}
                                </BadgedName>
                              </span>
                              {space.ended_at && (
                                <span>
                                  {formatRelativeTime(space.ended_at, i18n.language)}
                                </span>
                              )}
                              <span className="flex items-center gap-1">
                                <Users className="w-3 h-3" />
                                {Math.max(1, (space.speaker_count || 0) + (space.listener_count || 0))}
                              </span>
                              {space.started_at && space.ended_at && (
                                <span className="flex items-center gap-1">
                                  <Clock className="w-3 h-3" />
                                  {(() => {
                                    const dur = Math.round((new Date(space.ended_at).getTime() - new Date(space.started_at).getTime()) / 1000);
                                    const m = Math.floor(dur / 60);
                                    const s = dur % 60;
                                    return m > 0 ? spanText({ minute: m, second: s }) : spanText({ second: s });
                                  })()}
                                </span>
                              )}
                            </div>
                          </div>
                        </div>
                        {/* Waveform — full width; seek starts playback or scrubs */}
                        <div className={cn(
                          "hidden sm:flex items-center gap-2 flex-1 min-w-0 h-10 transition-all duration-300",
                          playingStageId === space.id ? "opacity-100 drop-shadow-[0_0_8px_rgba(255,255,255,0.3)]" : "opacity-40"
                        )}>
                          <StaticWaveform
                            seed={space.id}
                            className="w-full min-w-0 h-full flex-1"
                            animated={playingStageId === space.id}
                            volumeLevel={playingStageId === space.id ? playbackVolume : 0}
                            color={playingStageId === space.id ? 'rgba(255,255,255,0.95)' : undefined}
                            progress={playingStageId === space.id ? playbackProgress : undefined}
                            onSeek={space.recording_url ? (pos) => seekPastStage(space, pos) : undefined}
                          />
                          {playingStageId === space.id && playbackTimeLeft && (
                            <span className="text-[11px] text-white/70 tabular-nums shrink-0 w-10 text-right">{playbackTimeLeft}</span>
                          )}
                        </div>
                        <div className={cn(
                          "sm:hidden w-full min-w-0 transition-all duration-300",
                          playingStageId === space.id ? "opacity-100 drop-shadow-[0_0_8px_rgba(255,255,255,0.3)]" : "opacity-40"
                        )}>
                          <div className="h-12 w-full min-w-0">
                            <StaticWaveform
                              seed={space.id}
                              className="w-full h-full min-w-0"
                              animated={playingStageId === space.id}
                              volumeLevel={playingStageId === space.id ? playbackVolume : 0}
                              color={playingStageId === space.id ? 'rgba(255,255,255,0.95)' : undefined}
                              progress={playingStageId === space.id ? playbackProgress : undefined}
                              onSeek={space.recording_url ? (pos) => seekPastStage(space, pos) : undefined}
                            />
                          </div>
                          {playingStageId === space.id && playbackTimeLeft && (
                            <span className="block text-[11px] text-white/50 tabular-nums text-right mt-0.5">{playbackTimeLeft}</span>
                          )}
                        </div>
                        {/* Playback speed — persisted, shared with every other
                            surface that plays a recording. */}
                        {space.recording_url && <StageRateButton className="mr-1" />}
                        {/* Pop the corner player out — this is a drawer, so
                            listening on past the moment it closes is exactly
                            what somebody pressing play in here tends to want.
                            It no longer opens by itself. */}
                        {space.recording_url && (
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              if (playingStageId === space.id && playbackPopout) closeStagePopout();
                              else popOutStageRecording(space);
                            }}
                            aria-pressed={playingStageId === space.id && playbackPopout}
                            className={cn(
                              'shrink-0 w-8 h-8 rounded-lg flex items-center justify-center transition-all',
                              playingStageId === space.id && playbackPopout
                                ? 'text-white bg-white/10'
                                : 'text-white/40 hover:text-white hover:bg-white/10',
                            )}
                            title={
                              playingStageId === space.id && playbackPopout
                                ? t('stages.closeCornerPlayer')
                                : t('stages.popOutPlayer')
                            }
                          >
                            <PictureInPicture2 className="w-4 h-4" />
                          </button>
                        )}
                        {/* Transcript button — visible to everyone if recording exists */}
                        {space.recording_url && <StageRecordingLanguage space={space} className="max-w-44" />}
                        {space.recording_url && (
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              setTranscriptStage(space);
                            }}
                            className="shrink-0 w-8 h-8 rounded-lg flex items-center justify-center text-white/40 hover:text-white hover:bg-white/10 transition-all"
                            title={t('stages.viewTranscript')}
                          >
                            <FileText className="w-4 h-4" />
                          </button>
                        )}
                        {/* Delete button — only for the host */}
                        {walletAddress && space.host_wallet_address &&
                          walletAddress.toLowerCase() === space.host_wallet_address.toLowerCase() && (
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              askFirst({
                                title: t('stages.deleteRecordingConfirm'),
                                confirmLabel: t('common.delete'),
                                run: () => {
                                  void (async () => {
                                    if (playingStageId === space.id) {
                                      stopStageRecording();
                                    }
                                    if (walletAddress) {
                                      // Everything under the stage's folder — see
                                      // deleteStageRecordings. Finalising leaves the
                                      // original beside the indexed copy, and only
                                      // the copy was being removed.
                                      const { error } = await deleteStageRecordings(space.id, walletAddress);
                                      if (error) {
                                        toast.error(t('stages.deleteRecordingFailed', 'Could not delete the recording'));
                                        return;
                                      }
                                    }
                                    const { error: rowError } = await supabase.from('audio_spaces').delete().eq('id', space.id)
                                      .setHeader('x-wallet-address', (walletAddress || '').toLowerCase());
                                    if (rowError) {
                                      toast.error(t('stages.deleteStageFailed', 'Could not delete the stage'));
                                      return;
                                    }
                                    queryClient.invalidateQueries({ queryKey: ['past-stages'] });
                                    toast.success(t('stages.stageDeleted'));
                                  })();
                                },
                              });
                            }}
                            className="shrink-0 w-8 h-8 rounded-lg flex items-center justify-center text-white/30 hover:text-red-400 hover:bg-red-500/10 transition-all"
                            title={t('stages.deleteStage')}
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* ── Create View ─────────────────────────────────────────────── */}
          {view === 'create' && (
            <div className="space-y-4">
              {/* Now / later. Title and description are shared across both
                  modes, so switching does not throw away what was typed. */}
              <div className="flex gap-1 p-1 rounded-xl bg-white/[0.06]">
                {(['now', 'later'] as const).map((mode) => (
                  <button
                    key={mode}
                    onClick={() => setCreateMode(mode)}
                    className={cn(
                      'flex-1 flex items-center justify-center gap-1.5 py-2 rounded-lg text-sm font-medium transition-colors',
                      createMode === mode
                        ? 'bg-white/15 text-white'
                        : 'text-white/50 hover:text-white/80',
                    )}
                  >
                    {mode === 'now' ? <Mic className="w-3.5 h-3.5" /> : <Clock className="w-3.5 h-3.5" />}
                    {mode === 'now' ? t('stages.goLiveNow') : t('stages.schedule')}
                  </button>
                ))}
              </div>

              {createMode === 'later' ? (
                <>
                  <ScheduleStagePanel
                    title={title}
                    setTitle={setTitle}
                    description={description}
                    setDescription={setDescription}
                    onDone={() => {
                      setTitle.complete(title, '');
                      setDescription.complete(description, '');
                      setCreateMode('now');
                      setView('browse');
                      closeModal();
                    }}
                  />
                  <Button
                    variant="ghost"
                    onClick={() => setView('browse')}
                    className="w-full text-white/60 hover:text-white hover:bg-white/10"
                  >
                    <ChevronLeft className="w-4 h-4 mr-1" />
                    {t('stages.back')}
                  </Button>
                </>
              ) : (
              <>
              <div className="space-y-2">
                <label className="text-sm text-white/60">{t('stages.stageTitleLabel')}</label>
                <Input
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder={t('stages.stageTitlePlaceholder')}
                  className="bg-white/10 border-white/10 text-white placeholder:text-white/40 rounded-xl"
                  maxLength={100}
                />
              </div>

              <div className="space-y-2">
                <label className="text-sm text-white/60">{t('stages.descriptionLabel')}</label>
                <Textarea
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder={t('stages.descriptionPlaceholder')}
                  className="bg-white/10 border-white/10 text-white placeholder:text-white/40 rounded-xl resize-none"
                  rows={3}
                  maxLength={280}
                />
              </div>

              <label className="flex items-start gap-3 cursor-pointer" data-radio-show-toggle>
                <input
                  type="checkbox"
                  checked={radioShow}
                  onChange={(e) => setRadioShow(e.target.checked)}
                  className="mt-0.5 w-4 h-4 rounded accent-white/80 shrink-0"
                />
                <span className="min-w-0">
                  <span className="block text-sm text-white">{t('stages.radioShow.toggle')}</span>
                  <span className="block text-xs text-white/50 mt-0.5">{t('stages.radioShow.hint')}</span>
                </span>
              </label>

              {/* Asking for the voice clone, here — the only moment the host is
                  deciding what this stage is rather than running one. Ticking
                  it opens the setup step: record, pay, done, all before the
                  room opens. Leaving it off means international listeners still
                  get dubbing, just in a stock voice. */}
              <label
                className={cn(
                  'flex items-start gap-3',
                  isAuthenticated ? 'cursor-pointer' : 'opacity-50 cursor-not-allowed',
                )}
              >
                <input
                  type="checkbox"
                  checked={dubVoice}
                  disabled={!isAuthenticated}
                  onChange={(e) => {
                    if (e.target.checked) {
                      // Never tick straight from the box: the voice does not
                      // exist yet and has not been paid for. The step decides.
                      setView('voice');
                      return;
                    }
                    // Off is a server change, not a forgotten preference: the
                    // voice stays on the account but stops being the one
                    // dubbing speaks in. Switching back on later is free.
                    setDubVoice(false);
                    setDubVoiceConsent(false);
                    if (walletAddress) void releaseStageVoice(walletAddress);
                  }}
                  className="mt-0.5 w-4 h-4 rounded accent-white/80 shrink-0"
                />
                <span className="min-w-0">
                  <span className="block text-sm text-white">{t('stages.dubMeInMyVoice')}</span>
                  {!dubVoice && <span className="block text-xs text-white/50 mt-0.5">{t('stages.dubOffHint')}</span>}
                </span>
              </label>

              <Button
                onClick={handleCreate}
                disabled={!title.trim() || isLoading}
                className="w-full"
              >
                {isLoading ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <Mic className="w-4 h-4 mr-2" />}
                {t('stages.goLive')}
              </Button>

              <Button
                variant="ghost"
                onClick={() => setView('browse')}
                className="w-full text-white/60 hover:text-white hover:bg-white/10"
              >
                <ChevronLeft className="w-4 h-4 mr-1" />{_copy("copy.76900f1bfd16", { defaultValue: "Back" })}</Button>
              </>
              )}
            </div>
          )}

          {/* ── Voice setup ─────────────────────────────────────────────────
              Reached only by asking to be dubbed in your own voice. Sits
              between the create form and Go Live so the voice exists before
              the room does — the title and description typed so far are held
              in state and are still there on the way back. */}
          {view === 'voice' && !currentSpace && (
            <StageVoiceSetup
              wallet={walletAddress}
              displayName={user?.username || 'Host'}
              onReady={() => {
                setDubVoice(true);
                setDubVoiceConsent(true);
                setView('create');
              }}
              onCancel={() => {
                setDubVoice(false);
                setDubVoiceConsent(false);
                setView('create');
              }}
            />
          )}

          {/* ── Joining View — a stage was tapped directly from a feed card
              and the join hasn't connected yet. Shown instead of Browse so
              the Start Stage button never flashes on the way into a room
              someone else is already hosting. ── */}
          {view === 'live' && !currentSpace && isLoading && (
            <div data-page-loading role="status" aria-label={t('stages.joiningStageRoom')} className="flex flex-col items-center">
              <div className="flex items-center justify-center" style={{ height: heroCanvasH }}>
                <div className={cn('theme-skeleton rounded-full', wideRoom ? 'h-[150px] w-[150px]' : 'h-[108px] w-[108px]')} />
              </div>
              <div className="theme-skeleton mt-2 h-6 w-52 max-w-full rounded lg:h-7" />
              <div className="theme-skeleton mt-3 h-3 w-28 rounded" />
            </div>
          )}

          {/* ── Live View ───────────────────────────────────────────────── */}
          {(view === 'live' || currentSpace) && currentSpace && (
            <div className="relative pb-4 flex flex-col gap-4 lg:grid lg:grid-cols-[minmax(0,1fr)_380px] lg:gap-8">

              {/* The room's backdrop: the host's cover, or their picture when
                  there is none, blurred far back and heavily scrimmed so the
                  names and chat on top stay easy to read. */}
              <div
                data-media-scrim
                aria-hidden
                className="absolute -inset-x-4 -top-4 bottom-0 -z-10 overflow-hidden pointer-events-none rounded-2xl"
              >
                {(currentSpace.cover_image_url || stageHostAvatar) && (
                  <img
                    src={currentSpace.cover_image_url || stageHostAvatar}
                    alt=""
                    className={cn('w-full h-full object-cover', currentSpace.cover_image_url ? 'opacity-25' : 'opacity-30 blur-3xl scale-125')}
                  />
                )}
                <div className="absolute inset-0 bg-gradient-to-b from-black/40 via-black/70 to-black" />
              </div>

              {/* On a phone this wrapper steps aside (display: contents) so the
                  chat can sit straight under the stage, ahead of the tools:
                  the conversation is the room, and it used to be a long
                  scroll below the soundboard. Desktop keeps two columns. */}
              <div className="max-lg:contents max-lg:[&>*]:order-6 lg:space-y-4 min-w-0">
                {/* Hero: whoever holds the stage, wrapped in lines that move with the voice. */}
                <div className="relative flex flex-col items-center text-center max-lg:!order-1">
                  {featuredSpeaker && (
                    <div
                      className="relative flex items-center justify-center"
                      style={{ width: heroCanvasW, height: heroCanvasH }}
                    >
                      <StageSynthLoops
                        avatarSize={heroAvatar}
                        width={heroCanvasW}
                        height={heroCanvasH}
                        className="absolute inset-0 pointer-events-none"
                      />
                      <StageAvatar
                        address={featuredSpeaker.wallet_address}
                        avatar={featuredSpeaker.avatar}
                        name={featuredSpeaker.username}
                        size={heroAvatar}
                        className={cn(
                          'relative rounded-full bg-white/10 text-3xl shadow-[0_10px_40px_rgba(0,0,0,0.6)]',
                          wideRoom ? 'w-[150px] h-[150px]' : 'w-[108px] h-[108px]',
                        )}
                      />
                      {featuredSpeaker.is_muted && (
                        <div className="absolute bottom-[22%] right-[30%] w-7 h-7 rounded-full bg-black/70 border border-white/15 flex items-center justify-center">
                          <MicOff className="w-3.5 h-3.5 text-white/80" />
                        </div>
                      )}
                    </div>
                  )}

                  <h2 className="mt-1 px-4 text-[22px] lg:text-[28px] font-extrabold leading-tight text-white">{currentSpace.title}</h2>
                  <div className="mt-1.5 flex items-center justify-center gap-2 text-[13px]">
                    <span className="inline-flex items-center gap-1.5 text-[11px] font-extrabold tracking-wider" style={{ color: stageInk }}>
                      <span className="w-1.5 h-1.5 rounded-full" style={{ background: stageInk, boxShadow: `0 0 8px ${stageInk}` }} />
                      {t('stages.liveBadge')}
                    </span>
                    {featuredSpeaker && (
                      <span className="text-white/55 truncate max-w-[60vw]">@{featuredSpeaker.username || t('stages.anonymous')}</span>
                    )}
                  </div>
                  {currentSpace.description && (
                    <p className="mt-2 max-w-md text-sm text-white/55">{currentSpace.description}</p>
                  )}

                  {/* Everyone else with a mic, small, under the host. */}
                  {otherSpeakers.length > 0 && (
                    <div className="mt-4 flex flex-wrap justify-center gap-3">
                      {otherSpeakers.map((speaker) => (
                        <ParticipantAvatar
                          key={speaker.id}
                          participant={speaker}
                          isHost={speaker.role === 'host'}
                          canRemove={myRole === 'host' && speaker.role === 'speaker'}
                          onRemove={() => removeSpeaker(speaker.wallet_address)}
                          reactionEmoji={avatarReactions[speaker.wallet_address]}
                        />
                      ))}
                    </div>
                  )}
                </div>

              {/* How hot the room is, from everyone's reactions and chat. */}
              <StageCrowdEnergy spaceId={currentSpace.id} />

              {myRole === 'host' && walletAddress && (
                <StageEntryControls refreshSpaces={refreshSpaces} key={currentSpace.id} spaceId={currentSpace.id} wallet={walletAddress} />
              )}

              {/* Shared screen — only rendered while someone is actually sharing. */}
              <div className="max-lg:!order-2 empty:hidden">
                <StageScreenShare sharerName={currentSpace.host_username} />
              </div>

              {/* Hand Requests (Host only) */}
              {myRole === 'host' && handRequests.length > 0 && (
                <div className="max-lg:!order-3 space-y-2 border-t border-white/10 pt-3">
                  <h3 className="text-sm font-medium text-white flex items-center gap-2">
                    <Hand className="w-4 h-4" />{_copy("copy.f829dbe0ed70", { defaultValue: "Requests to speak ({{value1}})", value1: handRequests.length })}
                  </h3>
                  <div className="space-y-2">
                    {handRequests.map((request) => (
                      <HandRequestItem
                        key={request.id}
                        request={request}
                        onApprove={() => approveSpeaker(request.wallet_address)}
                        onDecline={() => declineHand(request.wallet_address)}
                      />
                    ))}
                  </div>
                </div>
              )}

              {/* The whole room, folded behind the face-pile chip. */}
              {showPeople && (
                <div className="border-t border-white/10 pt-3">
              {(listeners.length > 0 || waitingTotal > 0) && (
                <div className="space-y-2">
                  <h3 className="text-sm font-medium text-white/60 flex items-center gap-2">
                    <Users className="w-4 h-4" />{_copy("copy.bdf7c3345a42", { defaultValue: "Listeners ({{value1}})", value1: listeners.length })}
                    {waitingTotal > 0 && (
                      <span
                        className="text-xs text-white/60"
                        title={_copy("copy.dd3013799d07", { defaultValue: "Expected listeners who set a reminder: {{value1}}", value1: waitingTotal, value2: waitingTotal === 1 ? _copy("copy.fa51fd49abf6", { defaultValue: "is" }) : _copy("copy.ba78973ddcf9", { defaultValue: "are" }) })}
                      >
                        · {_copy("copy.0a9693fcf6bc", { defaultValue: "{{value1}} going", value1: waitingTotal })}</span>
                    )}
                  </h3>
                  <div className="-m-1.5 flex max-h-64 flex-wrap gap-3 overflow-y-auto overscroll-contain p-1.5">
                    {listeners.slice(0, MAX_LISTENER_FACES).map((listener) => (
                      <ListenerItem
                        key={listener.id}
                        participant={listener}
                        canInvite={myRole === 'host'}
                        onInvite={() => inviteSpeaker(listener.wallet_address)}
                        handRaised={raisedHands.has(listener.wallet_address.toLowerCase())}
                        reactionEmoji={avatarReactions[listener.wallet_address]}
                      />
                    ))}
                    {listeners.length > MAX_LISTENER_FACES && (
                      <div className="flex flex-col items-center gap-1">
                        <div className="w-8 h-8 rounded-lg bg-white/10 flex items-center justify-center text-xs text-white/60">
                          +{formatCount(listeners.length - MAX_LISTENER_FACES)}
                        </div>
                      </div>
                    )}
                    {waiting.map((face) => (
                      <PreAudienceItem key={face.address} face={face} />
                    ))}
                    {overflow > 0 && (
                      <div className="flex flex-col items-center gap-1">
                        <div
                          className="w-8 h-8 rounded-lg bg-white/[0.06] flex items-center justify-center text-xs text-white/40"
                          title={_copy("copy.909c3c953757", { defaultValue: "{{value1}} more set a reminder", value1: overflow })}
                        >
                          +{overflow}
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              )}

                </div>
              )}

              {myRole === 'listener' && <ListenerTimer />}
              {/* Voice Effect Selector (speakers only) */}
              {(myRole === 'host' || myRole === 'speaker') && (
                <VoiceEffectSelector activeEffect={voiceEffect} onSelect={setVoiceEffect} />
              )}

              {/* Soundboard — always visible for hosts */}
              {myRole === 'host' && (
                <StageSoundboard
                  isVisible={true}
                  onClose={() => {}}
                />
              )}

              {/* Radio. The host gets the deck; everyone else gets the label
                  for the music that is already arriving on the host's track,
                  which otherwise plays with nothing on screen to name it. */}
              {myRole === 'host' ? (
                <StageRadioPanel />
              ) : (
                <StageRadioNowPlaying spaceId={currentSpace.id} />
              )}

              {/* Text-to-Speech — hosts and speakers */}
              {(myRole === 'host' || myRole === 'speaker') && (
                <StageTTS />
              )}

              </div>

              {/* The audience's own channel. On desktop it is its own column,
                  full height; on a phone it takes the rest of the room under
                  the host, so the conversation is what you see, not a grid. */}
              <div className="max-lg:order-4 lg:sticky lg:top-0 lg:self-start min-w-0">
                <StageChat space={currentSpace} listClassName="h-[36dvh] lg:h-[calc(90dvh-250px)]" />
              </div>
            </div>
          )}
        </div>

        {/* Live subtitles — sits directly above the controls so it reads as part
            of the room chrome rather than floating over the speaker grid. */}
        {currentSpace && (
          <StageCaptionsOverlay spaceId={currentSpace.id} className="shrink-0 pb-2" />
        )}

        {/* Tips to the host play here for everyone, the way a live shows its gifts. */}
        {currentSpace && (
          <HostGiftEffects key={currentSpace.id} streamId={`stage-${currentSpace.id}`} paidTo={currentSpace.host_wallet_address} lift="6rem" />
        )}

        {/* Anchored Controls Bar — outside ScrollArea */}
        {currentSpace && (
          <div className="relative z-20 shrink-0 p-3 has-[[data-stage-reaction-strip]]:pt-20 bg-black/40 backdrop-blur-[24px]">
            {/* The hand key alone never said it worked. This stays for as long
                as the hand is up. */}
            {myRole === 'listener' && hasRaisedHand && (
              <div
                role="status"
                className="mx-auto mb-3 flex max-w-2xl items-center gap-2.5 rounded-[10px] border border-white/35 py-1.5 pl-3 pr-1.5 text-[13px] text-white"
              >
                <Hand className="w-[18px] h-[18px] shrink-0" />
                <span className="min-w-0 flex-1">{t('stages.handUpNote')}</span>
                <button type="button" onClick={lowerHand} className="min-h-9 shrink-0 px-2 font-bold hover:underline">
                  {t('stages.lowerHand')}
                </button>
              </div>
            )}
            {/* Wraps rather than overflowing: a host on a narrow phone can have
                mute, screen share, subtitles, minimise and leave all at once. */}
            <div className="flex flex-wrap items-center justify-center gap-2 sm:gap-3 max-w-2xl mx-auto">
              {/* Mute Button (speakers only) */}
              {(myRole === 'host' || myRole === 'speaker') && (
                <Button
                  onClick={toggleMute}
                  size="lg"
                  // The red has to come from the variant: the System themes
                  // repaint every default button, so a red class alone showed
                  // a muted mic in the same grey as an open one.
                  variant={isMuted ? 'destructive' : 'default'}
                  aria-pressed={!isMuted}
                  aria-label={isMuted ? t('stages.unmute') : t('stages.mute')}
                  title={isMuted ? t('stages.unmute') : t('stages.mute')}
                  className={cn(
                    "rounded-[10px] w-11 h-11 p-0 shrink-0",
                    isMuted
                      ? "text-white shadow-none"
                      : "bg-white/10 backdrop-blur-md border border-white/10 hover:bg-white/20 text-white",
                  )}
                >
                  {isMuted ? <MicOff className="w-5 h-5" /> : <Mic className="w-5 h-5" />}
                </Button>
              )}

              {/* Raise/Lower Hand (listeners only) */}
              {myRole === 'listener' && (
                <Button
                  onClick={hasRaisedHand ? lowerHand : raiseHand}
                  size="lg"
                  aria-pressed={hasRaisedHand}
                  aria-label={hasRaisedHand ? t('stages.lowerHand') : t('stages.raiseHand')}
                  title={hasRaisedHand ? t('stages.lowerHand') : t('stages.raiseHand')}
                  data-hand-raised={hasRaisedHand || undefined}
                  className={cn(
                    "rounded-[10px] w-11 h-11 p-0 shrink-0",
                    // Solid key while the hand is up, so it reads as on at a glance.
                    hasRaisedHand
                      ? "bg-none bg-white hover:bg-white text-zinc-950 border border-white shadow-none"
                      : "bg-white/10 backdrop-blur-md border border-white/10 hover:bg-white/20 text-white",
                  )}
                >
                  <Hand className="w-5 h-5" />
                </Button>
              )}

              {/* Tip the host. In the bar, next to the hand, so a listener
                  finds it the same way they find the tip on a live stream. */}
              {walletAddress && currentSpace.host_wallet_address &&
                currentSpace.host_wallet_address.toLowerCase() !== walletAddress.toLowerCase() && (
                <Button
                  onClick={() => setTipSpaceId(currentSpace.id)}
                  size="lg"
                  className="rounded-[10px] w-11 h-11 p-0 shrink-0 bg-white/10 backdrop-blur-md border border-white/10 hover:bg-white/20 text-white"
                  title={t('tip.toCreator', { name: currentSpace.host_username || t('stages.anonymous') })}
                  aria-label={t('tip.toCreator', { name: currentSpace.host_username || t('stages.anonymous') })}
                >
                  <Gem className="w-5 h-5" />
                </Button>
              )}

              {/* Reactions: the heart opens the strip just above the bar, as
                  in the app. It used to be a card far down the page. */}
              <StageReactions
                spaceId={currentSpace.id}
                onAvatarReaction={setAvatarReactions}
              />

              {/* Share screen (host, desktop only — canScreenShare is false
                  wherever getDisplayMedia isn't real, so no dead button). */}
              {myRole === 'host' && canScreenShare && (
                <Button
                  onClick={() => (isScreenSharing ? void stopScreenShare() : void startScreenShare())}
                  size="lg"
                  className={cn(
                    'rounded-[10px] w-11 h-11 p-0 shrink-0',
                    isScreenSharing
                      ? 'bg-white/20 hover:bg-white/30 text-white ring-2 ring-white/30'
                      : 'bg-white/10 backdrop-blur-md border border-white/10 hover:bg-white/20 text-white',
                  )}
                  title={isScreenSharing ? t('stages.stopSharingScreen') : t('stages.shareYourScreen')}
                >
                  {isScreenSharing ? <ScreenShareOff className="w-5 h-5" /> : <ScreenShare className="w-5 h-5" />}
                </Button>
              )}

              {/* Subtitles. Everyone gets the show/hide; a speaker also gets
                  the switch for whether their own voice is transcribed. */}
              <StageCaptionsButton
                isSpeaker={myRole === 'host' || myRole === 'speaker'}
                spaceId={currentSpace.id}
                wallet={walletAddress}
                // The room is a drawer: at the default layer its menu and bill open behind it.
                layerClassName="z-[10000]"
              />

              {/* Leave/End Button */}
              <Button
                onClick={handleEndOrLeave}
                size="lg"
                // Destructive variant, not red classes: see the mute key.
                variant="destructive"
                className="h-11 px-4 gap-2 font-bold shadow-none"
              >
                <X className="w-4 h-4" />
                {myRole === 'host' ? t('stages.endStage') : t('stages.leaveStage')}
              </Button>
            </div>
          </div>
        )}
      </DrawerContent>
    </Drawer>

      {currentSpace?.host_wallet_address && (
        <TipModalLazy key={currentSpace.id} open={tipSpaceId === currentSpace.id}
          onOpenChange={open => setTipSpaceId(open ? currentSpace.id : null)}
          creatorAddress={currentSpace.host_wallet_address}
          creatorName={currentSpace.host_username || undefined} tokenId="0" stageId={currentSpace.id} />
      )}

      {confirmDialog}

      <StageTranscriptDrawer
        space={transcriptStage}
        open={!!transcriptStage}
        onOpenChange={(o) => !o && setTranscriptStage(null)}
      />
    </>
  );
}

// ─── Sub-components ──────────────────────────────────────────────────────────

function StageCard({
  space,
  onJoin,
  onEnd,
  isLoading,
}: {
  space: AudioSpace;
  onJoin: () => void;
  /** Host-only, and only from outside the room — see StagesPage for the why. */
  onEnd?: () => void;
  isLoading: boolean;
}) {
  const { t } = useTranslation();
  return (
    <button
      onClick={onJoin}
      disabled={isLoading}
      className="w-full text-left p-4 bg-white/5 rounded-xl border border-white/10 hover:border-white/20 transition-colors cursor-pointer disabled:opacity-50"
    >
      <div className="flex items-center gap-2 mb-1">
        <LiveDot />
        <span className="text-xs text-white font-medium">{t('stages.liveBadge')}</span>
        {isLoading && <Loader2 className="w-3 h-3 animate-spin text-white/50" />}
        {onEnd && (
          // A <span>, because the whole card is already a <button> and the
          // parser unnests a nested one.
          <span
            role="button"
            tabIndex={0}
            title={t('stages.endThisStage')}
            onClick={(e) => {
              e.stopPropagation();
              onEnd();
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.stopPropagation();
                onEnd();
              }
            }}
            className="ml-auto px-2 py-0.5 rounded-lg text-[11px] font-medium text-red-400/70 hover:text-red-300 hover:bg-red-500/10 transition-colors cursor-pointer"
          >
            {t('stages.end')}
          </span>
        )}
      </div>
      <h4 className="font-medium text-white truncate">{space.title}</h4>
      {space.description && (
        <p className="text-sm text-white/50 line-clamp-2 mt-1">{space.description}</p>
      )}
      <div className="flex items-center gap-3 mt-2 text-sm text-white/50">
        <span className="flex items-center gap-1">
          <StageAvatar
            address={space.host_wallet_address}
            avatar={space.host_avatar}
            name={space.host_username}
            size={16}
            className="w-4 h-4 rounded-md text-[8px]"
          />
          <BadgedName address={space.host_wallet_address} lookupId={space.host_username || space.host_wallet_address}>
            @{space.host_username || t('stages.anonymous')}
          </BadgedName>
        </span>
        <span className="flex items-center gap-1">
          <Users className="w-3 h-3" />
          {Math.max(1, (space.speaker_count || 0) + (space.listener_count || 0))}
        </span>
      </div>
      <div className="mt-3 w-full h-10 rounded-lg overflow-hidden">
        <LiveWaveform active={true} barCount={60} />
      </div>
    </button>
  );
}

function resolveParticipantAvatar(participant: SpaceParticipant): string | undefined {
  const raw = participant.avatar;
  if (!raw) {
    // No avatar stored — try CDN fallback using wallet address
    return buildAvatarCdnFallbackUrl(participant.wallet_address);
  }
  // Try canonical CDN resolution
  return buildAvatarUrl(participant.wallet_address, raw) || raw;
}

function ParticipantAvatar({
  participant,
  isHost,
  canRemove,
  onRemove,
  reactionEmoji,
}: {
  participant: SpaceParticipant;
  isHost: boolean;
  canRemove: boolean;
  onRemove: () => void;
  reactionEmoji?: string;
}) {
  const { t: _copy } = _useCopy();
  const [imgFailed, setImgFailed] = useState(false);
  const speaking = useStageSpeaking(participant.wallet_address) && !participant.is_muted;
  const resolvedAvatar = resolveParticipantAvatar(participant);
  const cdnFallback = buildAvatarCdnFallbackUrl(participant.wallet_address, participant.avatar ?? undefined);
  const activeSrc = imgFailed ? cdnFallback : resolvedAvatar;

  return (
    <div className="flex flex-col items-center gap-1 group relative">
      <div className={cn(
        // Round, like the voice lines around the host: every face in the room
        // is a circle, so the ring and the picture inside it share one shape.
        "relative rounded-full p-0.5 ring-offset-2 ring-offset-black/60 transition-shadow duration-150",
        // A quiet ring for an open mic, a bright one while their voice is
        // actually coming through.
        speaking ? "ring-2 ring-white" : !participant.is_muted && "ring-1 ring-white/30",
      )}>
        <Avatar className="w-12 h-12 rounded-full">
          <AvatarImage
            src={activeSrc}
           
            onError={() => setImgFailed(true)}
          />
          <AvatarFallback className="bg-white/10 text-white">
            {participant.username?.[0]?.toUpperCase() || '?'}
          </AvatarFallback>
        </Avatar>
        {isHost && (
          <div className="absolute -right-1 -top-1 flex h-5 w-5 items-center justify-center rounded-full border border-white/20 bg-black/60 text-white backdrop-blur-sm">
            <Crown aria-hidden className="h-3 w-3" />
          </div>
        )}
        {participant.is_muted && (
          <div className="absolute -bottom-1 -right-1 w-5 h-5 bg-red-500 rounded-full flex items-center justify-center">
            <MicOff className="w-3 h-3 text-white" />
          </div>
        )}
        {/* Reaction emoji overlay */}
        {reactionEmoji && (
          <div className="absolute -bottom-1 -left-1 w-6 h-6 rounded-full bg-black/60 backdrop-blur-sm flex items-center justify-center text-sm border border-white/20">
            {reactionEmoji}
          </div>
        )}
      </div>
      <span className="text-xs text-white/60 truncate max-w-full">
        @{participant.username || _copy("copy.5430eeed859c", { defaultValue: "anon" })}
      </span>
      {canRemove && (
        <button
          type="button"
          onClick={onRemove}
          title={_copy("copy.44337551f194", { defaultValue: "Remove {{value1}} from the speakers", value1: participant.username || _copy("copy.5430eeed859c", { defaultValue: "anon" }) })}
          aria-label={_copy("copy.44337551f194", { defaultValue: "Remove {{value1}} from the speakers", value1: participant.username || _copy("copy.5430eeed859c", { defaultValue: "anon" }) })}
          // Always there: a host on a phone has no hover to reveal it with.
          className="absolute -top-2 -left-2 w-7 h-7 flex items-center justify-center before:absolute before:-inset-2 before:content-['']"
        >
          <span className="w-5 h-5 bg-red-500 rounded-full flex items-center justify-center">
            <X className="w-3 h-3 text-white" />
          </span>
        </button>
      )}
    </div>
  );
}

function ListenerItem({
  participant,
  canInvite,
  onInvite,
  handRaised,
  reactionEmoji,
}: {
  participant: SpaceParticipant;
  canInvite: boolean;
  onInvite: () => void;
  handRaised?: boolean;
  reactionEmoji?: string;
}) {
  const { t: _copy } = _useCopy();
  const [imgFailed, setImgFailed] = useState(false);
  const resolvedAvatar = resolveParticipantAvatar(participant);
  const cdnFallback = buildAvatarCdnFallbackUrl(participant.wallet_address, participant.avatar ?? undefined);
  const activeSrc = imgFailed ? cdnFallback : resolvedAvatar;

  return (
    <div className="relative group flex flex-col items-center gap-1">
      <div className="relative">
        <Avatar className="w-8 h-8 rounded-full">
          <AvatarImage
            src={activeSrc}
            onError={() => setImgFailed(true)}
          />
          <AvatarFallback className="bg-white/10 text-white text-xs">
            {participant.username?.[0]?.toUpperCase() || '?'}
          </AvatarFallback>
        </Avatar>
        {reactionEmoji && (
          <div className="absolute -bottom-1 -left-1 w-5 h-5 rounded-full bg-black/60 backdrop-blur-sm flex items-center justify-center text-xs border border-white/20">
            {reactionEmoji}
          </div>
        )}
        {!reactionEmoji && handRaised && (
          <div className="absolute -bottom-1 -left-1 w-5 h-5 rounded-full bg-black/60 backdrop-blur-sm flex items-center justify-center text-white border border-white/20">
            <Hand aria-hidden className="h-3 w-3" />
          </div>
        )}
        {canInvite && (
          <button
            onClick={onInvite}
            type="button"
            title={_copy("copy.6b3c0ea54711", { defaultValue: "Invite {{value1}} as speaker", value1: participant.username || _copy("copy.c4c05d40a8c3", { defaultValue: "listener" }) })}
            aria-label={_copy("copy.6b3c0ea54711", { defaultValue: "Invite {{value1}} as speaker", value1: participant.username || _copy("copy.c4c05d40a8c3", { defaultValue: "listener" }) })}
            // Always there, and the whole face is the target: a host on a
            // phone has no hover, and a 16px corner is not a button.
            className="absolute -inset-1.5 flex items-start justify-end"
          >
            <span className="w-[18px] h-[18px] bg-white rounded-md flex items-center justify-center shadow-[0_1px_4px_rgba(0,0,0,0.5)]">
              <UserPlus className="w-3 h-3 text-[#111114]" />
            </span>
          </button>
        )}
      </div>
      <span className="max-w-[60px] truncate text-[11px] text-white/60">
        @{participant.username || _copy("copy.5430eeed859c", { defaultValue: "anon" })}
      </span>
    </div>
  );
}

/**
 * A pre-audience seat: somebody who set a reminder and hasn't arrived.
 *
 * Same size and place in the crowd as a listener — that is the whole point, a
 * room with twelve faces in it reads as a room worth being in — but dimmed and
 * bell-marked, and with no host affordances: there is nothing to invite to the
 * mic, because there is no Agora connection behind this face.
 */
function PreAudienceItem({ face }: { face: StageReminderFace }) {
  const { t: _copy } = _useCopy();
  const [imgFailed, setImgFailed] = useState(false);
  const cdnFallback = buildAvatarCdnFallbackUrl(face.address);
  const resolved = buildAvatarUrl(face.address, face.avatarUrl) || cdnFallback;
  const activeSrc = imgFailed ? cdnFallback : resolved;

  return (
    <div
      className="relative flex flex-col items-center gap-1 opacity-40"
      title={_copy("copy.b287fad7b3cd", { defaultValue: "@{{value1}} said they're coming, not in the room yet", value1: face.username || _copy("copy.5430eeed859c", { defaultValue: "anon" }) })}
    >
      <div className="relative">
        <Avatar className="w-8 h-8 rounded-full">
          <AvatarImage src={activeSrc} onError={() => setImgFailed(true)} />
          <AvatarFallback className="bg-white/10 text-white text-xs">
            {face.username?.[0]?.toUpperCase() || '?'}
          </AvatarFallback>
        </Avatar>
        <div className="absolute -bottom-1 -left-1 w-4 h-4 rounded-full bg-black/70 flex items-center justify-center border border-white/20">
          <Bell className="w-2.5 h-2.5 text-white/70" />
        </div>
      </div>
      <span className="max-w-[60px] truncate text-[11px] text-white/60">
        @{face.username || _copy("copy.5430eeed859c", { defaultValue: "anon" })}
      </span>
    </div>
  );
}

function HandRequestItem({
  request,
  onApprove,
  onDecline,
}: {
  request: RaiseHandRequest;
  onApprove: () => void;
  onDecline: () => void;
}) {
  const { t: _copy } = _useCopy();
  const { t } = useTranslation();
  return (
    <div className="flex items-center justify-between gap-2 py-1">
      <div className="flex items-center gap-2 min-w-0">
        {/* The stored value is a CDN path, not a URL; handed to <img> raw it
            resolved against the page and 404d, so every raised hand showed an
            initial even for people with a picture. */}
        <StageAvatar
          address={request.wallet_address}
          avatar={request.avatar}
          name={request.username}
          size={32}
          className="w-8 h-8 rounded-full bg-white/10 text-xs"
        />
        <span className="text-sm text-white truncate">{request.username || t('stages.anonymous')}</span>
      </div>
      <div className="flex items-center gap-2 shrink-0">
        <Button onClick={onDecline} size="sm" variant="ghost" className="text-white/70 hover:text-white hover:bg-white/10 border-0">{_copy("copy.a2d285b35287", { defaultValue: "Decline" })}</Button>
        <Button onClick={onApprove} size="sm" className="bg-white/10 hover:bg-white/20 text-white border-0">{_copy("copy.6007acbe30b2", { defaultValue: "Approve" })}</Button>
      </div>
    </div>
  );
}

/** Faces drawn in the room list before it falls back to a count. */
const MAX_LISTENER_FACES = 200;

/** Stages this tab has already counted a listen for. */
const countedListens = new Set<string>();

export default AudioSpacesModalBody;
