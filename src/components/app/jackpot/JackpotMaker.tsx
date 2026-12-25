/**
 * Who came up with the jackpot: their own picture, name and badge, read from
 * their account so a new picture or badge shows here too. Opens their profile.
 */
import { useQuery } from '@tanstack/react-query';
import { personMenu } from '@/lib/item-menu';
import { useNavigate } from 'react-router-dom';
import { getAccountInfo } from '@/lib/api/dehub/users';
import { useJackpotCopy } from '@/lib/jackpot';
import { profilePath } from '@/lib/profile-path';
import { useNameBadgeUrl } from '@/hooks/use-name-badge-url';
import { NameBadgeStill } from '@/components/app/NameBadgeStill';
import { useStoriesStore } from '@/store/storiesStore';
import { PersonAvatar } from './JackpotParts';

/** @nickrookie. By wallet: a handle can change hands. */
const MAKER = '0x737a2ef51dada6c163ea4a8a91a59b0c6bf91f47';

export function JackpotMaker() {
  const { tx } = useJackpotCopy();
  const navigate = useNavigate();
  const { data } = useQuery({ queryKey: ['jackpot-maker'], queryFn: () => getAccountInfo(MAKER), staleTime: 600_000, retry: 1 });
  const badge = useNameBadgeUrl({ address: MAKER, hidden: data?.hideBadgeAndBalance, badgeBalance: data?.badgeBalance, badgeLock: data?.badgeLock, username: data?.username, lookupId: MAKER });
  // Its room is kept, so nothing moves when the name lands.
  if (!data?.username) return <span data-jp-maker />;
  return (
    <button type="button" data-jp-maker {...personMenu(data.username)} onClick={() => { useStoriesStore.getState().closeViewer(); navigate(profilePath(data.username)); }}>
      <PersonAvatar person={{ address: MAKER, username: data.username, avatar: data.avatarImageUrl }} size={24} />
      <span data-jp-maker-name>
        <b>{tx('by', { name: `@${data.username}` })}</b>
        <NameBadgeStill src={badge} />
      </span>
    </button>
  );
}
