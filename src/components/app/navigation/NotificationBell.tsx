import type { CSSProperties } from 'react';
import Bell from '@/components/ui/cut-icons/alerts';
import { formatNotificationCount, useShowNotificationCount } from '@/lib/notification-count-pref';
import { NavUnreadDot } from './NavUnreadDot';
import './notification-bell.css';

export function NotificationBell({ unread = 0, size = 26, active = true }: {
  unread?: number;
  size?: number;
  active?: boolean;
}) {
  const showCount = useShowNotificationCount();
  const style = { width: size, height: size, '--bell-size': `${size}px` } as CSSProperties;
  return (
    <span className="notification-bell" style={style} aria-hidden="true"
      data-unread={unread > 0} data-unread-count={unread}>
      <Bell size={size} />
      {showCount ? unread > 0 && (
        <span className="notification-bell__count" data-testid="notification-bell-count">
          {formatNotificationCount(unread)}
        </span>
      ) : <NavUnreadDot unread={unread} active={active} />}
    </span>
  );
}
