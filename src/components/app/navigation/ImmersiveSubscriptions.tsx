import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { isLiveSubscription, readMySubscriptions } from '@/lib/api/dehub/subscriptions';
import { getAccountSummaries } from '@/lib/api/dehub/users';
import { buildAvatarUrl } from '@/lib/media-url';
import { profilePath } from '@/lib/profile-path';

export default function ImmersiveSubscriptions({ wallet }: { wallet: string }) {
  const { t } = useTranslation();
  const [expanded, setExpanded] = useState(false);
  const { data: plans = [] } = useQuery({
    queryKey: ['subscriptions', 'guide', wallet],
    queryFn: readMySubscriptions,
    staleTime: 60_000,
  });
  const creators = [...new Set(plans
    .filter(plan => plan.subscriberAddress?.toLowerCase() === wallet && isLiveSubscription(plan))
    .map(plan => (plan.creatorAddress || plan.plan?.address || '').toLowerCase())
    .filter(Boolean))];
  const { data: profiles = [] } = useQuery({
    queryKey: ['guide-subscription-profiles', wallet, creators],
    queryFn: () => getAccountSummaries(creators),
    enabled: creators.length > 0,
    staleTime: 5 * 60_000,
  });
  const byAddress = new Map(profiles.filter(p => !p.isBanned).map(p => [p.address.toLowerCase(), p]));
  const people = creators.flatMap(address => {
    const person = byAddress.get(address);
    return person ? [person] : [];
  });
  if (!people.length) return null;
  return <>
    <div data-im-guide-heading>{t('sidebar.subscriptions', 'Subscriptions')}</div>
    {(expanded ? people : people.slice(0, 3)).map(person => {
      const name = person.displayName || person.username || person.address;
      return <Link key={person.address} data-im-creator to={profilePath(person.username || person.address)}>
        <Avatar className="size-8 shrink-0">
          <AvatarImage src={person.avatarImageUrl ? buildAvatarUrl(person.address, person.avatarImageUrl) : undefined} alt="" />
          <AvatarFallback aria-hidden>{name.slice(0, 1)}</AvatarFallback>
        </Avatar>
        <span>{name}</span>
      </Link>;
    })}
    {people.length > 3 && <button type="button" aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>
      {expanded ? t('common.showLess', 'Show less') : t('common.showMore', 'Show more')}
    </button>}
  </>;
}
