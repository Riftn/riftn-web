import { useTranslation } from 'react-i18next';
import { useAuth } from '@/contexts/AuthContext';
import { useSubscriberGroups } from '@/hooks/use-subscriber-groups';
import { cn } from '@/lib/utils';

/** Under "Subscribers": which of the creator's subscriber group chats also get the post. */
export function SubscriberGroupPicker({ value, onChange, className }: { value: string[]; onChange: (ids: string[]) => void; className?: string }) {
  const { t } = useTranslation();
  const { walletAddress } = useAuth();
  const { data } = useSubscriberGroups(walletAddress);
  const groups = Object.values(data ?? {});
  if (!groups.length) return null;
  const label = t('subscriptions.alsoSendTo', 'Also send to');

  return (
    <div className={className} data-share-groups>
      <div role="group" aria-label={label} className="flex flex-wrap items-center gap-1.5">
        <span className="me-1 text-xs text-white/70">{label}</span>
        {groups.map(group => {
          const on = value.includes(group.id);
          return (
            <button key={group.id} type="button" role="checkbox" aria-checked={on}
              onClick={() => onChange(on ? value.filter(id => id !== group.id) : [...value, group.id])}
              className={cn('inline-flex min-w-0 max-w-full items-center rounded-lg px-2.5 py-1 text-xs font-medium transition-colors',
                on ? 'bg-white text-black' : 'bg-white/10 text-white hover:bg-white/15')}>
              <span className="truncate">{group.name}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
