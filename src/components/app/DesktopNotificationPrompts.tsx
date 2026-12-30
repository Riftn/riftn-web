import { NotificationsPromptToast } from './NotificationsPromptToast';
import { PushBlockedToast } from './PushBlockedToast';

export default function DesktopNotificationPrompts() {
  return <><NotificationsPromptToast /><PushBlockedToast /></>;
}
