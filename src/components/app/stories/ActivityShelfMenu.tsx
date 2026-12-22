import { useTranslation } from 'react-i18next';
import { Eye, EyeOff, Maximize2, MessageCircle, Minimize2, Play } from 'lucide-react';
import Plus from '@/components/ui/cut-icons/add';
import { toast } from 'sonner';
import { MessageMenu, type MessageMenuAction } from '@/components/app/chat/MessageMenu';
import Blocked from '@/components/ui/cut-icons/blocked';
import Mute from '@/components/ui/cut-icons/mute';
import Mic from '@/components/ui/cut-icons/mic';
import { useAuth } from '@/contexts/AuthContext';
import { useBlockAuthor } from '@/hooks/use-block-author';
import { useMuteAuthor } from '@/hooks/use-mute-author';
import { setActivityBarHidden, setActivityExpanded, setActivityItemsHidden, useActivityShelfPreferences } from '@/lib/activity-shelf-preferences';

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

export function ActivityShelfMenu({ request, onClose, bar = 'activity', onModerated }: {
  request: ActivityMenuRequest | null;
  onClose: () => void;
  bar?: 'activity' | 'status';
  onModerated?: () => void;
}) {
  const { t } = useTranslation();
  const { statusesHidden, expanded } = useActivityShelfPreferences();
  const restoring = bar === 'status' && statusesHidden;
  const { isAuthenticated, walletAddress, openLoginModal } = useAuth();
  const { blockAuthor } = useBlockAuthor();
  const { muteAuthor } = useMuteAuthor();
  const target = request?.target;
  const creator = target?.creator;
  const actions: MessageMenuAction[] = [{
    key: 'hide-bar',
    label: restoring ? t('notes.showStatusBar', 'Show status bar') : bar === 'status' ? t('notes.hideStatusBar', 'Hide status bar') : t('stories.activity.hideBar', 'Hide activity bar'),
    icon: restoring ? <Eye /> : <EyeOff />,
    onSelect: () => setActivityBarHidden(!restoring, bar),
  }];
  // A busy row turns into faces only; this keeps the full pills instead.
  if (bar === 'activity') actions.push({
    key: 'expand',
    label: expanded ? t('stories.activity.compact', 'Compact activity info') : t('stories.activity.expand', 'Expand activity info'),
    icon: expanded ? <Minimize2 /> : <Maximize2 />,
    onSelect: () => setActivityExpanded(!expanded),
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
    const moderate = (action: typeof muteAuthor) => {
      if (!isAuthenticated) { openLoginModal(); return; }
      void action(creator.address, creator.name ?? undefined, onModerated);
    };
    actions.push({
      key: 'mute', label: t('postOptions.muteCreator', 'Mute creator'), icon: <Mute />,
      divided: true, onSelect: () => moderate(muteAuthor),
    }, {
      key: 'block', label: t('postOptions.blockCreator', 'Block creator'), icon: <Blocked />,
      destructive: true, onSelect: () => moderate(blockAuthor),
    });
  }

  return <MessageMenu point={request?.point ?? null} onClose={onClose} quickReactions={null} actions={actions}
    label={bar === 'status' ? t('notes.statusOptions', 'Status options') : t('stories.activity.options', 'Activity options')} />;
}
