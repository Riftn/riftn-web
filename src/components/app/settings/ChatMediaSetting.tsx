/**
 * Settings → Chat → Chat media: opens every photo, GIF and voice note from
 * your group, channel and community chats (ChatMediaSheet).
 */
import { lazy, Suspense, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ChevronRight } from 'lucide-react';
import Images from '@/components/ui/cut-icons/images';
import { SettingsRow } from '@/components/app/settings/SettingsRow';

const ChatMediaSheet = lazy(() => import('@/components/app/chat/ChatMediaSheet').then((m) => ({ default: m.ChatMediaSheet })));

export function ChatMediaSetting() {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  // Stays mounted after the first open so closing slides out.
  const [mounted, setMounted] = useState(false);
  return (
    <>
      <SettingsRow
        as="button"
        anchor="chat-media"
        icon={<Images />}
        title={t('chatMedia.title', 'Chat media')}
        description={t('chatMedia.settingDesc', 'Photos, GIFs and voice notes from your group and community chats')}
        action={<ChevronRight className="h-4 w-4 text-zinc-500" />}
        onClick={() => { setMounted(true); setOpen(true); }}
      />
      {mounted && (
        <Suspense fallback={null}>
          <ChatMediaSheet open={open} onOpenChange={setOpen} />
        </Suspense>
      )}
    </>
  );
}
