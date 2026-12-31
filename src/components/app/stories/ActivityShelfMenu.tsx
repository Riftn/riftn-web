import { useTranslation } from 'react-i18next';
import { Eye, EyeOff, Maximize2, MessageCircle, Minimize2, Play, Tag } from 'lucide-react';
import Plus from '@/components/ui/cut-icons/add';
import { toast } from 'sonner';
import { MessageMenu, type MessageMenuAction } from '@/components/app/chat/MessageMenu';
import Blocked from '@/components/ui/cut-icons/blocked';
import Mute from '@/components/ui/cut-icons/mute';
import Mic from '@/components/ui/cut-icons/mic';
import { useAuth } from '@/contexts/AuthContext';
import { useBlockAuthor } from '@/hooks/use-block-author';
import { openHidePerson } from '@/lib/hide-person';
import { setActivityBarHidden, setActivityItemsHidden, setActivityTagsHidden, setActivityView, useActivityShelfPreferences } from '@/lib/activity-shelf-preferences';

export type ActivityTarget = {
  kind: 'story' | 'stage' | 'stream' | 'status' | 'activity';
  ids: string[];
  open: () => void;
  /** Your own story: one tap already plays it, so the menu offers a new one. */
  add?: () => void;
  creator?: { address: string; name?: string | null };
};

export type ActivityMenuRequest = {
  point: { x: number; y: number };
  target?: ActivityTarget;
};

export function ActivityShelfMenu({ request, onClose, bar = 'activity', compact = false, onModerated }: {
  request: ActivityMenuRequest | null;
  onClose: () => void;
  bar?: 'activity' | 'status';
  /** The row is showing faces only right now. */
  compact?: boolean;
  onModerated?: () => void;
}) {
  const { t } = useTranslation();
  const { statusesHidden, tagsHidden } = useActivityShelfPreferences();
  const restoring = bar === 'status' && statusesHidden;
  const { isAuthenticated, walletAddress, openLoginModal } = useAuth();
  const { blockAuthor } = useBlockAuthor();
  const target = request?.target;
  const creator = target?.creator;
  const actions: MessageMenuAction[] = [{
    key: 'hide-bar',
    label: restoring ? t('notes.showStatusBar', 'Show status bar') : bar === 'status' ? t('notes.hideStatusBar', 'Hide status bar') : t('stories.activity.hideBar', 'Hide activity bar'),
    icon: restoring ? <Eye /> : <EyeOff />,
    onSelect: () => setActivityBarHidden(!restoring, bar),
  }];
  // Always offers the look the row does not have right now.
  if (bar === 'activity') actions.push({
    key: 'expand',
    label: compact ? t('stories.activity.expand', 'Expand activity info') : t('stories.activity.compact', 'Compact activity bar'),
    icon: compact ? <Maximize2 /> : <Minimize2 />,
    onSelect: () => setActivityView(compact ? 'full' : 'faces'),
  });
  // Only faces wear their tag on the picture; full pills say it in words.
  if (bar === 'activity' && compact) actions.push({
    key: 'tags',
    label: tagsHidden ? t('stories.activity.showTags', 'Show tags') : t('stories.activity.hideTags', 'Hide tags'),
    icon: <Tag />,
    onSelect: () => setActivityTagsHidden(!tagsHidden),
  });

  if (target) {
    const other = target.kind === "activity";
    const story = target.kind === 'story';
    const stage = target.kind === 'stage';
    const status = target.kind === 'status';
    actions.push({
      key: 'hide-item',
      label: other ? t("notes.hide", { defaultValue: "Hide" }) : status ? t('notes.hideStatus', 'Hide status') : story ? t('stories.activity.hideStory', 'Hide story') : t('stories.activity.hideLive', 'Hide live'),
      icon: <EyeOff />,
      onSelect: () => {
        setActivityItemsHidden(target.ids, true);
        toast.success(other ? t("leaderboard.hidden", { defaultValue: "Hidden" }) : status ? t('notes.statusHidden', 'Status hidden') : story ? t('stories.activity.storyHidden', 'Story hidden') : t('stories.activity.liveHidden', 'Live hidden'), {
          action: { label: t('common.undo', 'Undo'), onClick: () => setActivityItemsHidden(target.ids, false) },
        });
      },
    }, target.add ? {
      key: 'add',
      label: t('stories.addStory', 'Add a story'),
      icon: <Plus />,
      onSelect: target.add,
      divided: true,
    } : {
      key: 'open',
      label: other ? t("moderationPage.open", { defaultValue: "Open" }) : status ? t('notes.viewStatus', 'View status') : stage ? t('stories.activity.join', 'Join') : t('stories.activity.watch', 'Watch'),
      icon: status ? <MessageCircle /> : stage ? <Mic /> : <Play />,
      onSelect: target.open,
      divided: true,
    });
  }

  if (creator?.address && creator.address.toLowerCase() !== walletAddress?.toLowerCase()) {
    const signedIn = (run: () => void) => () => { if (isAuthenticated) run(); else openLoginModal(); };
    actions.push({
      key: 'mute', label: t('hidePerson.menu', 'Hide or mute'), icon: <Mute />,
      divided: true, onSelect: signedIn(() => openHidePerson({ address: creator.address, name: creator.name, onChange: change => { if (change.theirStories === false || change.theirPosts === false) onModerated?.(); } })),
    }, {
      key: 'block', label: t('postOptions.blockCreator', 'Block creator'), icon: <Blocked />,
      destructive: true, onSelect: signedIn(() => { void blockAuthor(creator.address, creator.name ?? undefined, onModerated); }),
    });
  }

  return <MessageMenu point={request?.point ?? null} onClose={onClose} quickReactions={null} actions={actions}
    label={bar === 'status' ? t('notes.statusOptions', 'Status options') : t('stories.activity.options', 'Activity options')} />;
}
