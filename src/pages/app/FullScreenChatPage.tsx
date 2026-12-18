import '@/styles/immersive-pages.css';
import MessagesPage from '@/pages/app/MessagesPage';
import { useAppTheme } from '@/contexts/ThemeContext';
import { useIsDesktopViewport } from '@/hooks/use-is-desktop';

/** riftn.com/chat: Messages with nothing else on screen. */
export default function FullScreenChatPage() {
  const { theme } = useAppTheme();
  const desktop = useIsDesktopViewport(theme === 'immersive');
  return <MessagesPage fullscreen immersiveWindow={theme === 'immersive' && desktop} />;
}
