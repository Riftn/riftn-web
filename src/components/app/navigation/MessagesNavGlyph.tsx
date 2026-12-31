import type { LucideProps } from 'lucide-react';
import MessageEnvelope from '@/components/ui/cut-icons/message-envelope';
import { formatNotificationCount, useShowMessagesCount } from '@/lib/notification-count-pref';
import { NavUnreadDot } from './NavUnreadDot';
import './messages-nav-glyph.css';

export function MessagesNavGlyph({ unread, className, ...props }: LucideProps & { unread: number }) {
  const showCount = useShowMessagesCount();
  return (
    <span className="messages-nav-glyph" data-unread={unread > 0} data-unread-count={unread}>
      <MessageEnvelope className={className} {...props} />
      {showCount ? unread > 0 && (
        <span className="messages-nav-glyph__count" data-testid="messages-nav-count">
          {formatNotificationCount(unread)}
        </span>
      ) : <NavUnreadDot unread={unread} />}
    </span>
  );
}
