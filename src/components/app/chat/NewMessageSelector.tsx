/**
 * NewMessageSelector
 * ==================
 * What the + in Messages opens: your note, a direct message, a new group,
 * or a new channel.
 */

import { useTranslation } from 'react-i18next';
import MessageCircle from '@/components/ui/cut-icons/message-envelope';
import Users from '@/components/ui/cut-icons/communities';
import Megaphone from '@/components/ui/cut-icons/advertising';
import Quote from '@/components/ui/cut-icons/quote';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';

interface NewMessageSelectorProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSelectDM: () => void;
  onSelectNote?: () => void;
  onSelectGroup?: () => void;
  onSelectChannel?: () => void;
}

export function NewMessageSelector({ open, onOpenChange, onSelectDM, onSelectNote, onSelectGroup, onSelectChannel }: NewMessageSelectorProps) {
  const { t } = useTranslation();
  const options = [
    onSelectNote && {
      key: 'note',
      icon: Quote,
      title: t('notes.addStatus', { defaultValue: 'Add status' }),
      detail: t('notes.optionDetail', { defaultValue: 'A short line, song or GIF for 24 hours' }),
      onSelect: onSelectNote,
    },
    {
      key: 'dm',
      icon: MessageCircle,
      title: t('communities.newChat.message', { defaultValue: 'New message' }),
      onSelect: onSelectDM,
    },
    onSelectGroup && {
      key: 'group',
      icon: Users,
      title: t('communities.newChat.newGroup', { defaultValue: 'New group' }),
      onSelect: onSelectGroup,
    },
    onSelectChannel && {
      key: 'channel',
      icon: Megaphone,
      title: t('communities.newChat.newChannel', { defaultValue: 'New channel' }),
      detail: t('communities.newChat.channelDetail', { defaultValue: 'Broadcast to followers, free or paid' }),
      onSelect: onSelectChannel,
    },
  ].filter(Boolean) as { key: string; icon: typeof Users; title: string; detail?: string; onSelect: () => void }[];

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="bg-black/60 backdrop-blur-[24px] border border-white/10 shadow-2xl max-w-sm" data-new-message-selector>
        <DialogHeader>
          <DialogTitle className="text-white text-center">{t('communities.newChat.title', { defaultValue: 'Start something' })}</DialogTitle>
        </DialogHeader>

        <div className="divide-y divide-white/10">
          {options.map(({ key, icon: Icon, title, detail, onSelect }) => (
            <button
              key={key}
              type="button"
              data-new-message-option={key}
              onClick={() => {
                onOpenChange(false);
                onSelect();
              }}
              className="flex min-h-14 w-full items-center gap-3.5 py-3 text-start"
            >
              <Icon className="size-5 shrink-0 text-white" />
              <span className="min-w-0">
                <span className="block font-semibold text-white">{title}</span>
                {detail && <span className="block text-sm text-white/60">{detail}</span>}
              </span>
            </button>
          ))}
        </div>
      </DialogContent>
    </Dialog>
  );
}
