import { stageRoomLabel, stageTopicLabel, stageHeadcount } from '@/i18n/stage-room-copy';
import { walledRow } from '@/components/ErrorBoundary';
import { ConfirmTick } from '@/components/ui/confirm-tick';
import { fetchStageRecordings, hasStageRecording } from '@/lib/stage-recordings';
import { countdownParts, useMinuteTick } from '@/lib/schedule/countdown';
import { useTranslation as _useCopy } from 'react-i18next';
/**
 * Stages Page
 * ===========
 * Dedicated /stages hub for live audio rooms ("Stages"). Discovery lives here;
 * the live / create experience stays in the persistent AudioSpacesModal +
 * StageMiniPlayer (opened from here and across the app), so a stage keeps
 * running while you browse.
 *
 * Follows the Music/Explore page pattern: a sticky transparent
 * [data-feed-nav-outer] wrapper holding one [data-page-bento] glass surface
 * (branding + tab strip), with the feed content clipped at the bento's top
 * edge via useFeedSwallowClip (the "swallowing pill").
 */

import { BrandIcon } from '@/components/app/war/WarHudIcon';
import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { IslandAction, KitButton, PageBody, PageIsland, PageTabs } from '@/components/app/page-kit/PageKit';
import { Clock, Loader2, BellRing, History, ChevronRight } from "lucide-react";
import Radio from "@/components/ui/cut-icons/live";
import Users from "@/components/ui/cut-icons/communities";
import CalendarDays from "@/components/ui/cut-icons/events";

import Plus from "@/components/ui/cut-icons/add";
import ChatGlyph from "@/components/ui/cut-icons/chat";
import Share2 from "@/components/ui/cut-icons/feedshare";
import Bell from "@/components/ui/cut-icons/alerts";
import Mic from "@/components/ui/cut-icons/mic";

import { format, formatDistanceToNowStrict } from 'date-fns';
import { dehubLinkFor } from '@/lib/dehub-links';
import { cn } from '@/lib/utils';
import { SEOHead } from '@/components/SEOHead';
import { COLOURFUL, useAppTheme } from '@/contexts/ThemeContext';
import { useLiveSpacesFailed, useSpacesLoading, useStage } from '@/contexts/StageContext';
import { useStageConfirm } from '@/components/app/spaces/StageConfirm';
import { useAuth } from '@/contexts/AuthContext';
import { ShareEntityDrawer } from '@/components/app/ShareEntityDrawer';
import { stageRoomStyle } from '@/lib/stage-room-colour';
import { SquareDoor } from '@/components/app/stages/SquareDoor';
import { PastStagesList } from '@/components/app/stages/PastStagesList';
import { PastStageCard } from '@/components/app/stages/PastStageCard';
import { StageHostLink } from '@/components/app/stages/StageHostLink';
import { BadgedName } from '@/components/app/BadgedName';
import { StageReminderFaces } from '@/components/app/stages/StageReminderFaces';
import { StageCoverArt } from '@/components/app/stages/StageCoverArt';
import { StageAvatar } from '@/components/app/stages/StageAvatar';
import { buildAvatarUrl, buildAvatarCdnFallbackUrl } from '@/lib/media-url';
import { useStageReminder } from '@/hooks/use-stage-reminders';
import { useMyStages, myStagesKeys } from '@/hooks/use-my-stages';
import { supabase } from '@/integrations/supabase/client';
import stagesMicIcon from '@/assets/icons/stages-mic-icon.webp';
import { matchesStageSearch, STAGE_TOPICS, type StageTopic } from '@/lib/stage-topics';
import type { AudioSpace } from '@/types/audio-spaces.types';

import { formatCount } from '@/lib/format-count';
import { isRadioShow } from '@/lib/stage-radio-show';
import { PersonName } from '@/components/app/person/PersonName';
import { LoadFailed } from '@/components/app/LoadFailed';
import { PageRowsLoading } from '@/components/app/page-kit/PageRowsLoading';
type StagesTab = 'live' | 'upcoming' | 'recorded' | 'hosting';

type StagesTabDef = { icon: typeof Radio; labelKey: string; value: StagesTab };

const STAGES_TABS: StagesTabDef[] = [
  { icon: Radio, labelKey: 'stages.tabLive', value: 'live' },
  { icon: CalendarDays, labelKey: 'stages.tabUpcoming', value: 'upcoming' },
  { icon: Clock, labelKey: 'stages.tabRecorded', value: 'recorded' },
];

/**
 * Only rendered for people who actually run rooms — see useMyStages. A
 * listener has nothing to put in it, and a fourth tab that is always empty
 * costs everyone else width on a strip that already scrolls on mobile.
 */
const HOSTING_TAB: StagesTabDef = { icon: Mic, labelKey: 'stages.tabHosting', value: 'hosting' };

/**
 * A stage that has been announced but has not started.
 *
 * Leads with the cover graphic when the host set one — an announcement in a
 * list of announcements is competing for attention, which is the whole reason
 * the graphic exists. It sits above the text rather than behind it (see
 * StageCoverArt) in a consistent 16:9 frame. Without a cover the card shows
 * the stage's generated poster (GeneratedStageCover).
 */
const ScheduledStageCard = walledRow(function ScheduledStageCard({
  space,
  isHost,
  isBusy,
  onStart,
  onCancel,
  onShare,
}: {
  space: AudioSpace;
  isHost: boolean;
  isBusy: boolean;
  onStart: () => void;
  onCancel: () => void;
  onShare: () => void;
}) {
  const { t: _copy } = _useCopy();
  const { t } = useTranslation();
  const startsAt = space.scheduled_at ? new Date(space.scheduled_at) : null;
  const now = useMinuteTick();
  const isOverdue = !!startsAt && startsAt.getTime() < now;
  const countdown = countdownParts(startsAt, now);
  const avatar =
    buildAvatarUrl(space.host_wallet_address || '', space.host_avatar) ||
    buildAvatarCdnFallbackUrl(space.host_wallet_address || '');
  const { isAuthenticated } = useAuth();
  // The host starts the stage; a reminder is for everyone waiting on them.
  const { hasReminder, toggleReminder } = useStageReminder(space.id);
  const [cheer, setCheer] = useState(0);

  return (
    <div
      data-page-bento
      data-stage-card="scheduled"
      style={stageRoomStyle(space.id)}
      className="relative rounded-2xl overflow-hidden flex flex-col border border-transparent bg-zinc-900"
    >
      <StageCoverArt src={space.cover_image_url} title={space.title} stage={space} />

      <div className="relative p-4 flex flex-col flex-1">
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-1.5 px-2 py-1 rounded-lg bg-white/10">
            <CalendarDays className="w-3 h-3 text-zinc-300" />
            <span className="text-zinc-300 text-xs font-medium">
              {isOverdue || !countdown ? t('stages.startingSoon') : t('whenSheet.startsIn', { defaultValue: 'Starts in {{time}}', time: countdown })}
            </span>
          </div>
          <div className="flex items-center gap-1">
            {isAuthenticated && !isHost && (
              <button
                onClick={() => { if (!hasReminder) setCheer(taps => taps + 1); toggleReminder(); }}
                title={hasReminder ? t('stages.removeReminder') : t('stages.remindMe')}
                aria-label={hasReminder ? t('stages.removeReminder') : t('stages.remindMe')}
                aria-pressed={hasReminder}
                className={cn(
                  // ui/button's default 3D glass variant at icon-chip size —
                  // keep in sync with buttonVariants in components/ui/button.
                  'w-7 h-7 rounded-lg flex items-center justify-center transition-all disabled:opacity-60',
                  'bg-gradient-to-br backdrop-blur-xl border active:scale-[0.97] motion-reduce:active:scale-100',
                  hasReminder
                    ? 'from-white/30 via-white/15 to-white/10 border-white/40 text-white shadow-[0_4px_16px_rgba(0,0,0,0.2),inset_0_1px_0_rgba(255,255,255,0.5),inset_0_-1px_0_rgba(255,255,255,0.15)]'
                    : 'from-white/20 via-white/10 to-white/5 border-white/30 text-white/70 hover:text-white hover:from-white/30 hover:via-white/15 hover:to-white/10 shadow-[0_4px_16px_rgba(0,0,0,0.2),inset_0_1px_0_rgba(255,255,255,0.4),inset_0_-1px_0_rgba(255,255,255,0.1)]',
                )}
              >
                {hasReminder ? cheer > 0 ? <ConfirmTick cheer={cheer} /> : <BellRing className="w-3.5 h-3.5" /> : <Bell className="w-3.5 h-3.5" />}
              </button>
            )}
            <button
              onClick={onShare}
              title={t('stages.shareStage')}
              aria-label={t('stages.shareStage')}
              className="w-7 h-7 rounded-lg flex items-center justify-center text-white/40 hover:text-white hover:bg-white/10 transition-colors"
            >
              <Share2 className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        <div className="flex items-center gap-3 mb-3">
          <StageHostLink
            space={space}
            avatarUrl={avatar || undefined}
            className="group/host flex items-center gap-3 min-w-0 flex-1"
          >
            <StageAvatar
              address={space.host_wallet_address}
              avatar={space.host_avatar}
              name={space.host_username}
              size={40}
              className="w-10 h-10 rounded-lg ring-2 ring-white/20 text-sm"
            />
            <div className="min-w-0 flex-1">
              <p className="text-zinc-500 text-[11px]">{t('stages.hostedBy')}</p>
              <BadgedName
                address={space.host_wallet_address}
                lookupId={space.host_username || space.host_wallet_address}
                className="text-white text-xs font-medium group-hover/host:underline"
              >
                <PersonName handle address={space.host_wallet_address} person={{ username: space.host_username }} />
              </BadgedName>
            </div>
          </StageHostLink>
        </div>

        <h3 className="text-white font-semibold text-sm line-clamp-2">{space.title}</h3>
        {startsAt && (
          <p className="text-zinc-300 text-xs mt-1.5 flex items-center gap-1.5">
            <CalendarDays className="w-3 h-3 shrink-0" />
            {format(startsAt, 'EEE, MMM d · h:mm a')}
            {!isOverdue && (
              <span className="text-zinc-500">{_copy("copy.1345f685c721", { defaultValue: "· in " })}{formatDistanceToNowStrict(startsAt)}</span>
            )}
          </p>
        )}
        {space.description && (
          <p className="text-zinc-500 text-xs mt-1 line-clamp-2">{space.description}</p>
        )}

        <StageReminderFaces spaceId={space.id} className="mt-2.5" />

        {isHost && (
          <div className="flex gap-2 mt-3">
            <button
              onClick={onStart}
              disabled={isBusy}
              className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-white text-black hover:bg-white/90 text-sm font-medium transition-colors disabled:opacity-60"
            >
              {isBusy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Radio className="w-4 h-4" />}
              {t('stages.startNow')}
            </button>
            <button
              onClick={onCancel}
              disabled={isBusy}
              className="px-3 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-white/70 hover:text-white text-sm transition-colors disabled:opacity-60"
            >
              {t('stages.cancel')}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}, (props) => props.space, 'ScheduledStageCard');

function ColourfulLiveArt() {
  const id = useId();
  return (
    <div style={{ position: 'relative', maxWidth: 128, margin: 'auto', aspectRatio: '1' }}>
      <svg width="100%" height="100%" viewBox="0 0 120 120">
        <defs>
          <radialGradient id={id + '-pink'} cx="50%" cy="50%" r="50%">
            <stop offset="0" stopColor="#ff39ba" />
            <stop offset="1" stopColor="#a71aff" stopOpacity={0} />
          </radialGradient>
          <radialGradient id={id + '-blue'} cx="50%" cy="50%" r="50%">
            <stop offset="0" stopColor="#39eeff" />
            <stop offset="1" stopColor="#006aff" stopOpacity={0} />
          </radialGradient>
        </defs>
        <ellipse cx="46" cy="59" rx="48" ry="58" fill={'url(#' + id + '-pink)'} />
        <ellipse cx="82" cy="54" rx="39" ry="54" fill={'url(#' + id + '-blue)'} />
        <path d="M1 61h38 M5 59v4 M9 56v10 M13 52v18 M17 55v12 M21 45v32 M25 50v22 M29 39v44 M33 49v24 M37 53v16"
          stroke="#ff9e62" strokeWidth={2} strokeLinecap="round" />
        <path d="M78 61h41 M81 51v20 M85 45v32 M89 50v22 M93 42v38 M97 53v16 M101 48v26 M105 54v14 M109 57v8 M113 59v4"
          stroke="#66eeff" strokeWidth={2} strokeLinecap="round" />
      </svg>
      <img
        src="/brand-kit/icons/mic-240.webp"
        alt=""
        style={{
          position: 'absolute', top: '6%', left: '20%', width: '70%', height: '88%',
          objectFit: 'contain', transform: 'scaleX(-1) rotate(18deg)',
        }}
      />
    </div>
  );
}

const LiveStageCard = walledRow(function LiveStageCard({
  space,
  isCurrent,
  isLoading,
  onOpen,
  onShare,
  onEnd,
}: {
  space: AudioSpace;
  isCurrent: boolean;
  isLoading: boolean;
  onOpen: () => void;
  onShare: () => void;
  onEnd?: () => void;
}) {
  const { t } = useTranslation();
  const total = Math.max(1, (space.speaker_count || 1) + (space.listener_count || 0));
  const isRadio = isRadioShow(space);
  const host = space.host_username || '';
  const action = isCurrent ? stageRoomLabel(t, 'returnToStage') : t('stages.join');

  const { data: participants = [] } = useQuery({
    queryKey: ['stage-list-faces', space.id, space.speaker_count, space.listener_count],
    enabled: total > 1,
    placeholderData: (previous) => previous,
    staleTime: 20_000,
    queryFn: async () => {
      const { data, error } = await supabase.from('space_participants')
        .select('id, wallet_address, username, avatar')
        .eq('space_id', space.id)
        .neq('role', 'host')
        .is('left_at', null)
        .order('joined_at', { ascending: false })
        .limit(4);
      if (error) throw error;
      return data;
    },
  });

  const { themeChoice } = useAppTheme();
  const hasFaces = total > 1 && participants.length > 0;
  const colourful = themeChoice === COLOURFUL;
  const separateAudience = colourful && hasFaces;
  // The host is shown above and is included in the room total.
  const extraParticipants = total - 1 - participants.length;
  const audienceLabel = (
    <span className={cn('inline-flex items-center gap-1', separateAudience && 'ms-auto font-semibold text-white')} aria-label={stageHeadcount(t, total)}>
      <Users className="h-3.5 w-3.5" aria-hidden="true" />
      {formatCount(total)}
    </span>
  );
  const faces = hasFaces && (
    <div data-stage-faces className={separateAudience ? 'flex items-center gap-1' : 'flex -space-x-1.5'} aria-hidden="true">
      {participants.map((person) => (
        <StageAvatar key={person.id} address={person.wallet_address} avatar={person.avatar}
          name={person.username} size={separateAudience ? 32 : 22}
          className={cn('rounded-full ring-1 text-[9px]', separateAudience ? 'h-8 w-8 ring-violet-400/60' : 'h-[22px] w-[22px] ring-background')} />
      ))}
      {separateAudience && extraParticipants > 0 && (
        <span className="inline-flex h-8 min-w-8 items-center justify-center rounded-full border border-white/15 bg-white/10 px-1 text-[10px] font-semibold text-white" dir="ltr">
          {extraParticipants > 99 ? '99+' : `+${formatCount(extraParticipants)}`}
        </span>
      )}
    </div>
  );

  const liveBadge = (
    <span data-stage-live-chip data-radio={isRadio || undefined} className={cn('inline-flex items-center gap-1.5 rounded-md px-1.5 py-0.5 font-semibold',
      isRadio ? 'bg-sky-500/15 text-sky-400' : 'bg-rose-500/15 text-rose-400')}>
      <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-current" />
      {isRadio ? stageRoomLabel(t, 'liveRadio') : t('stages.live')}
    </span>
  );
  const roomMeta = (!separateAudience || space.entry_locked || space.topic) && (
    <div data-room-meta className={cn(
      'flex min-w-0 flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-muted-foreground',
      colourful ? 'mt-1' : 'col-span-full sm:col-start-2',
    )}>
      {!colourful && liveBadge}
      {space.entry_locked && <span className="rounded-md bg-amber-500/15 px-1.5 py-0.5 font-semibold text-amber-400">{stageRoomLabel(t, 'entryLocked')}</span>}
      {space.topic && <span className="rounded-md bg-foreground/10 px-1.5 py-0.5">{stageTopicLabel(t, space.topic)}</span>}
      {!separateAudience && audienceLabel}
      {!separateAudience && faces}
    </div>
  );

  return (
    <article
      data-page-bento
      data-stage-card="live"
      style={stageRoomStyle(space.id)}
      className="grid grid-cols-[4rem_minmax(0,1fr)_auto] items-start gap-x-3 gap-y-2 overflow-hidden rounded-2xl border border-transparent bg-zinc-900 p-3 sm:grid-cols-[7rem_minmax(0,1fr)_auto] sm:items-center sm:gap-4"
    >
      <div data-room-art aria-hidden="true" className="mt-0.5 self-start overflow-hidden rounded-lg sm:mt-0 sm:self-center">
        {colourful && !space.cover_image_url ? (
          <ColourfulLiveArt />
        ) : (
          <StageCoverArt src={space.cover_image_url} stage={space} />
        )}
      </div>
      <div data-room-info className="min-w-0">
        {colourful && liveBadge}
        <h3 className="line-clamp-2 text-sm font-semibold text-foreground sm:text-base">{space.title}</h3>
        {colourful && roomMeta}
        <StageHostLink space={space} avatarUrl={buildAvatarUrl(space.host_wallet_address, space.host_avatar) || undefined} className="mt-1 flex w-fit max-w-full items-center gap-1.5 text-xs text-muted-foreground hover:underline">
          <StageAvatar address={space.host_wallet_address} avatar={space.host_avatar} name={host} size={20}
            className="h-5 w-5 shrink-0 rounded-full text-[9px]" />
          <BadgedName address={space.host_wallet_address} lookupId={space.host_username || space.host_wallet_address} className="truncate">@{host}</BadgedName>
        </StageHostLink>
        {space.description && <p className="mt-1.5 line-clamp-1 text-xs text-muted-foreground">{space.description}</p>}
      </div>
      <div data-room-actions className="flex flex-col items-end gap-1.5">
        <KitButton onClick={onOpen} disabled={isLoading} data-stage-join className="whitespace-nowrap">
          {isLoading ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <Mic aria-hidden="true" className="hidden h-4 w-4 [[data-colourful]_&]:block" />}
          <span className={isLoading ? 'sr-only' : undefined}>{action}</span>
        </KitButton>
        <div className="flex items-center gap-1">
          <button type="button" onClick={onShare} title={t('stages.shareStage')} aria-label={t('stages.shareStage')}
            className="grid h-8 w-8 place-items-center rounded-lg text-muted-foreground hover:bg-foreground/10 hover:text-foreground">
            <Share2 className="h-4 w-4" />
          </button>
          {onEnd && (
            <button type="button" onClick={onEnd} aria-label={t('stages.endThisStage')}
              className="h-8 rounded-lg px-2 text-xs font-medium text-destructive hover:bg-destructive/10">
              {t('stages.end')}
            </button>
          )}
        </div>
      </div>
      {!colourful && roomMeta}
      {separateAudience && (
        <div data-room-audience className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
          {faces}
          {audienceLabel}
        </div>
      )}
    </article>
  );
}, (props) => props.space, 'LiveStageCard');

export default function StagesPage() {
  const { t: _copy } = _useCopy();
  const { t, i18n } = useTranslation();
  const [roomFilter, setRoomFilter] = useState<StageTopic | null>(null);
  const [roomSearch, setRoomSearch] = useState('');
  const navigate = useNavigate();
  const [activeTab, setActiveTab] = useState<StagesTab>('live');
  const {
    liveSpaces,
    scheduledSpaces,
    currentSpace,
    refreshSpaces,
    joinSpace,
    openModal,
    startScheduledSpace,
    cancelScheduledSpace,
    endStageById,
  } = useStage();
  const { ask: askFirst, dialog: confirmDialog } = useStageConfirm();
  const { isAuthenticated, walletAddress } = useAuth();
  const listsLoading = useSpacesLoading();
  const liveFailed = useLiveSpacesFailed();
  const queryClient = useQueryClient();
  const [joiningId, setJoiningId] = useState<string | null>(null);
  const [busyScheduledId, setBusyScheduledId] = useState<string | null>(null);
  const [shareSpace, setShareSpace] = useState<AudioSpace | null>(null);

  const { themeChoice } = useAppTheme();
  const colourful = themeChoice === COLOURFUL;
  const showPastWithLive = colourful && !roomFilter && !roomSearch.trim();
  // Share the Recorded tab's query and reuse its cached results.
  const hasLiveNow =
    liveSpaces.length > 0 || (!!currentSpace && !liveSpaces.some((s) => s.id === currentSpace.id));
  const { data: recentPastStages = [] } = useQuery({
    queryKey: ['past-stages'],
    enabled: activeTab === 'live' && (!hasLiveNow || showPastWithLive),
    queryFn: () => fetchStageRecordings(),
    select: (stages: AudioSpace[]) => stages.filter(hasStageRecording),
    staleTime: 5 * 60_000,
  });

  // Everything this wallet hosts or holds a mic on, across every status.
  const { stages: myStages, isLoading: isLoadingMine, hasAny: isAStageHost } = useMyStages();
  const tabs = useMemo(
    () => (isAStageHost ? [...STAGES_TABS, HOSTING_TAB] : STAGES_TABS),
    [isAStageHost],
  );

  // Land on a tab that has something in it. Live wins when a room is running;
  // with nothing live, an announced stage is the next best thing to show, and
  // "Live" showing its empty state while Upcoming holds a stage reads as the
  // page being empty. This defers to the visitor the moment they pick a tab
  // themselves — including onto an empty one, which is a legitimate choice.
  const tabChosen = useRef(false);
  const chooseTab = useCallback((tab: StagesTab) => {
    tabChosen.current = true;
    setActiveTab(tab);
  }, []);
  useEffect(() => {
    if (tabChosen.current) return;
    if (liveSpaces.length > 0) setActiveTab('live');
    else if (scheduledSpaces.length > 0) setActiveTab('upcoming');
  }, [liveSpaces.length, scheduledSpaces.length]);

  // Signing out (or losing the last stage) takes the Hosting tab away with
  // it; standing on it at that moment would leave the page blank.
  useEffect(() => {
    if (activeTab === 'hosting' && !isAStageHost) setActiveTab('live');
  }, [activeTab, isAStageHost]);

  const handleOpenLive = async (space: AudioSpace) => {
    if (!isAuthenticated) {
      navigate(new URL(dehubLinkFor.stage(space)).pathname);
      return;
    }
    if (currentSpace?.id === space.id) {
      openModal('live');
      return;
    }
    setJoiningId(space.id);
    try {
      const ok = await joinSpace(space.id);
      if (ok) {
        openModal('live');
        supabase.rpc('increment_stage_listens', { p_space_id: space.id }).then(() => {});
      }
    } finally {
      setJoiningId(null);
    }
  };

  /**
   * A host looking at their own live room from outside it.
   *
   * That is either a room they wandered away from, or — the case this exists
   * for — one whose launch failed after the row went live, which can never be
   * joined and, until now, could never be ended either.
   */
  const canEndFromOutside = (space: AudioSpace) =>
    !!walletAddress &&
    space.host_wallet_address?.toLowerCase() === walletAddress.toLowerCase() &&
    currentSpace?.id !== space.id;

  const handleEndLive = (space: AudioSpace) => {
    askFirst({
      title: t('stages.endStage'),
      text: _copy("copy.2996d70c40ce", { defaultValue: "End \"{{value1}}\"? It comes off the air for everyone.", value1: space.title }),
      confirmLabel: t('stages.endStage'),
      run: () => {
        void (async () => {
          // The Hosting tab is its own query, so the context's own refresh does
          // not reach it — the row would sit there still labelled LIVE.
          if (await endStageById(space.id)) {
            await queryClient.invalidateQueries({ queryKey: myStagesKeys.all });
          }
        })();
      },
    });
  };

  /**
   * Starting and cancelling a scheduled stage, shared by the Upcoming list and
   * the Hosting tab.
   *
   * These lived inline at both call sites as identical copies, and neither
   * refreshed the Hosting query — the same gap `handleEndLive` above documents
   * and closes for ending. So a host who started a scheduled stage went live
   * and then found it still sitting under Scheduled, and cancelling one left it
   * listed as though it were still going to happen. The row only corrected
   * itself on a reload.
   */
  const handleStartScheduled = async (space: AudioSpace) => {
    setBusyScheduledId(space.id);
    try {
      const ok = await startScheduledSpace(space.id);
      if (ok) openModal('live');
    } finally {
      setBusyScheduledId(null);
      await queryClient.invalidateQueries({ queryKey: myStagesKeys.all });
    }
  };

  const handleCancelScheduled = (space: AudioSpace) => {
    askFirst({
      title: _copy("copy.3f84a1d2d692", { defaultValue: "Cancel stage" }),
      text: _copy("copy.becca700f302", { defaultValue: "Cancel \"{{value1}}\"? The link stops working.", value1: space.title }),
      confirmLabel: _copy("copy.3f84a1d2d692", { defaultValue: "Cancel stage" }),
      cancelLabel: _copy("copy.fdce5da2cec2", { defaultValue: "Keep it" }),
      run: () => {
        void (async () => {
          setBusyScheduledId(space.id);
          try {
            await cancelScheduledSpace(space.id);
          } finally {
            setBusyScheduledId(null);
            await queryClient.invalidateQueries({ queryKey: myStagesKeys.all });
          }
        })();
      },
    });
  };

  const renderUpcoming = () => {
    if (scheduledSpaces.length === 0) {
      return (
        <div data-page-bento data-kit-section className="bg-zinc-900 p-8 text-center">
          <BrandIcon src={stagesMicIcon} alt="" className="w-14 h-14 mx-auto mb-4 opacity-60 object-contain" />
          <h2 className="text-white font-semibold">{t('stages.nothingScheduled')}</h2>
          <KitButton onClick={() => openModal('create')} className="mt-4 inline-flex items-center gap-2">
            <CalendarDays className="w-4 h-4" />
            {t('stages.scheduleAStage')}
          </KitButton>
        </div>
      );
    }

    return (
      <div className="space-y-2 sm:space-y-3">
        {scheduledSpaces.map((space) => (
          <ScheduledStageCard
            key={space.id}
            space={space}
            isHost={
              !!walletAddress &&
              space.host_wallet_address?.toLowerCase() === walletAddress.toLowerCase()
            }
            isBusy={busyScheduledId === space.id}
            onStart={() => handleStartScheduled(space)}
            onCancel={() => handleCancelScheduled(space)}
            onShare={() => setShareSpace(space)}
          />
        ))}
      </div>
    );
  };

  const recentRecordings = recentPastStages.length > 0 && (
    <div>
      <div data-scene-pane className="flex items-center justify-between px-1 mb-2">
        <h3 className={cn('text-white font-semibold text-sm', colourful && 'flex items-center gap-2')}>
          {colourful && <History size={17} className="shrink-0 text-violet-400" aria-hidden="true" />}
          {t('stages.pastStages')}
        </h3>
        <button
          onClick={() => chooseTab('recorded')}
          className={cn('text-zinc-400 hover:text-white text-sm transition-colors', colourful && 'flex max-w-[45%] shrink-0 items-center gap-1')}
        >
          {t('stages.seeAll')}
          {colourful && <ChevronRight size={14} className="shrink-0 rtl:rotate-180" aria-hidden="true" />}
        </button>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-2 sm:gap-3">
        {recentPastStages.slice(0, 6).map((space) => (
          <PastStageCard key={space.id} space={space} />
        ))}
      </div>
    </div>
  );

  const renderLive = () => {
    const resume =
      currentSpace && !liveSpaces.some((s) => s.id === currentSpace.id) ? currentSpace : null;
    const hasAny = liveSpaces.length > 0 || !!resume;

    if (!hasAny && listsLoading) return <PageRowsLoading rows={4} />;
    if (!hasAny && liveFailed) {
      return <><div data-page-bento data-kit-section className="bg-zinc-900"><LoadFailed onRetry={refreshSpaces} size="section" /></div>{recentRecordings}</>;
    }

    if (!hasAny) {
      // Nothing live is the common case, so don't dead-end here: offer the
      // create CTA and then fall back to recorded stages, which are always
      // worth listening to.
      return (
        <>
          <div data-page-bento data-kit-section className="bg-zinc-900 p-8 text-center">
            <BrandIcon src={stagesMicIcon} alt="" className="w-14 h-14 mx-auto mb-4 opacity-60 object-contain" />
            <h2 className="text-white font-semibold">{t('stages.noLiveStages')}</h2>
            <KitButton onClick={() => openModal('create')} className="mt-4 inline-flex items-center gap-2">
              <Plus className="w-4 h-4" />
              {t('stages.startAStageButton')}
            </KitButton>
          </div>

          {recentRecordings}
        </>
      );
    }

    const visible = liveSpaces.filter((space) =>
      (!roomFilter || space.topic === roomFilter) &&
      matchesStageSearch(space, roomSearch, i18n.language)
    );
    return (
      <div className="space-y-2 sm:space-y-3">
        <div className="space-y-2 px-1">
          <input type="search" value={roomSearch} onChange={(event) => setRoomSearch(event.target.value)}
            aria-label={stageRoomLabel(t, 'searchRooms')} placeholder={stageRoomLabel(t, 'searchRooms')}
            className="w-full rounded-xl border border-foreground/15 bg-foreground/5 px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground" />
          <div data-room-topics className="flex flex-wrap gap-1.5" role="group" aria-label={stageRoomLabel(t, 'roomTopic')}>
            {([null, ...STAGE_TOPICS] as const).map((topic) => (
              <button type="button" key={topic ?? 'all'} aria-pressed={roomFilter === topic} onClick={() => setRoomFilter(topic)}
                className={cn('rounded-lg border px-2.5 py-1.5 text-xs font-medium',
                  roomFilter === topic ? 'border-primary/35 bg-primary/15 text-foreground' : 'border-foreground/10 text-muted-foreground hover:text-foreground')}>
                {topic ? stageTopicLabel(t, topic) : stageRoomLabel(t, 'topicAll')}
              </button>
            ))}
          </div>
        </div>
        {visible.length === 0 && !resume && (
          <p className="py-4 text-center text-sm text-muted-foreground" role="status">{stageRoomLabel(t, 'noMatchingRooms')}</p>
        )}
        {resume && (
          <LiveStageCard
            key={resume.id}
            space={resume}
            isCurrent
            isLoading={joiningId === resume.id}
            onOpen={() => handleOpenLive(resume)}
            onShare={() => setShareSpace(resume)}
          />
        )}
        {visible.map((space) => (
          <LiveStageCard
            key={space.id}
            space={space}
            isCurrent={currentSpace?.id === space.id}
            isLoading={joiningId === space.id}
            onOpen={() => handleOpenLive(space)}
            onShare={() => setShareSpace(space)}
            onEnd={canEndFromOutside(space) ? () => handleEndLive(space) : undefined}
          />
        ))}
        {showPastWithLive && recentRecordings}
      </div>
    );
  };

  /**
   * "Hosting" — your own rooms, in the order you care about them.
   *
   * Grouped by status rather than listed flat: a live room needs opening, an
   * announced one needs starting or cancelling, and an ended one is a
   * recording to play back. Those are three different jobs, so they get three
   * different cards — the same ones the public tabs use.
   */
  const renderHosting = () => {
    if (isLoadingMine) {
      return (
        <div className="space-y-2 sm:space-y-3">
          {[0, 1, 2].map((i) => (
            <div data-skeleton-group key={i} data-page-bento className="bg-zinc-900 rounded-2xl p-4 animate-pulse">
              <div className="h-4 w-2/3 bg-zinc-800 rounded mb-2" />
              <div className="h-3 w-1/3 bg-zinc-800 rounded" />
            </div>
          ))}
        </div>
      );
    }

    const mine = {
      live: myStages.filter((s) => s.status === 'live'),
      scheduled: myStages.filter((s) => s.status === 'scheduled'),
      ended: myStages.filter((s) => s.status === 'ended'),
    };

    return (
      <div className="space-y-5">
        {mine.live.length > 0 && (
          <div className="space-y-2 sm:space-y-3">
            <h3 className="text-white font-semibold text-sm px-1">{t('stages.liveNow')}</h3>
            {mine.live.map((space) => (
              <LiveStageCard
                key={space.id}
                space={space}
                isCurrent={currentSpace?.id === space.id}
                isLoading={joiningId === space.id}
                onOpen={() => handleOpenLive(space)}
                onShare={() => setShareSpace(space)}
                onEnd={canEndFromOutside(space) ? () => handleEndLive(space) : undefined}
              />
            ))}
          </div>
        )}

        {mine.scheduled.length > 0 && (
          <div className="space-y-2 sm:space-y-3">
            <h3 className="text-white font-semibold text-sm px-1">{t('stages.scheduled')}</h3>
            {mine.scheduled.map((space) => (
              <ScheduledStageCard
                key={space.id}
                space={space}
                isHost={
                  !!walletAddress &&
                  space.host_wallet_address?.toLowerCase() === walletAddress.toLowerCase()
                }
                isBusy={busyScheduledId === space.id}
                onStart={() => handleStartScheduled(space)}
                onCancel={() => handleCancelScheduled(space)}
                onShare={() => setShareSpace(space)}
              />
            ))}
          </div>
        )}

        {/* Past rooms go through the shared player so "Hosting" can play a
            recording back without bouncing you to the Recorded tab. */}
        <div className="space-y-2 sm:space-y-3">
          <h3 className="text-white font-semibold text-sm px-1">{t('stages.past')}</h3>
          <PastStagesList
            spaces={mine.ended}
            emptyTitle={t('stages.hostingEmptyTitle')}
          />
        </div>
      </div>
    );
  };

  return (
    <div className="min-h-screen" data-stages-page>
      <SEOHead
        title={t('stages.seoTitle')}
        description={_copy("copy.6cbd1288cf63", { defaultValue: "Join live audio Stages, listen back to recorded conversations, and go live with your own room on Riftn, the decentralized, open source social platform." })}
        url="https://riftn.com/stages"
        jsonLd={{
          '@context': 'https://schema.org',
          '@type': 'CollectionPage',
          name: 'Riftn Stages',
          url: 'https://riftn.com/stages',
          description: _copy("copy.9670b2daa982", { defaultValue: "Live audio rooms and recorded conversations on Riftn." }),
          isPartOf: { '@type': 'WebSite', name: 'Riftn', url: 'https://riftn.com' },
        }}
      />
      <h1 className="sr-only">{t('stages.seoHeading')}</h1>

      <PageIsland
        icon={<BrandIcon src={stagesMicIcon} alt="" className="h-8 w-8 object-contain" />}
        title={_copy("copy.3a17aa4e4abb", { defaultValue: "Stages" })}
        subtitle={
          liveSpaces.length > 0
            ? t('stages.liveCount', { count: liveSpaces.length })
            : scheduledSpaces.length > 0
              ? t('stages.upcomingCount', { count: scheduledSpaces.length })
              : undefined
        }
        actions={
          <>
            <IslandAction
              label={t('debates.title', { defaultValue: 'Debates' })}
              onClick={() => navigate('/debates')}
            >
              <ChatGlyph className="h-[18px] w-[18px]" />
            </IslandAction>
            <IslandAction
              label={isAuthenticated ? t('stages.startAStage') : t('stages.logInToStart')}
              onClick={() => openModal('create')}
            >
              <Plus className="h-[18px] w-[18px]" />
            </IslandAction>
          </>
        }
        tabs={
          <PageTabs
            value={activeTab}
            onChange={chooseTab}
            tabs={tabs.map((tab) => ({
              id: tab.value,
              label: t(tab.labelKey),
              icon: <tab.icon className="h-4 w-4" />,
            }))}
          />
        }
      />

      <PageBody>
        {activeTab === 'live' && <SquareDoor />}
        {activeTab === 'live'
          ? renderLive()
          : activeTab === 'upcoming'
            ? renderUpcoming()
            : activeTab === 'hosting'
              ? renderHosting()
              : <PastStagesList />}
      </PageBody>

      {/* Share sheet — copy link / send in a DM / post to feed, same as posts */}
      <ShareEntityDrawer
        open={!!shareSpace}
        onOpenChange={(o) => !o && setShareSpace(null)}
        url={shareSpace ? dehubLinkFor.stage(shareSpace) : ''}
        shareTitle={shareSpace?.title}
      />
      {confirmDialog}
    </div>
  );
}
