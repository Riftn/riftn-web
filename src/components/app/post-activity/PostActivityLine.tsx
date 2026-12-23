import { memo, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { Flag } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { PersonName } from '@/components/app/person/PersonName';
import { buildAvatarUrl } from '@/lib/media-url';
import { formatCount, formatTimeAgo } from '@/lib/feed-utils';
import { asReaction, reactionMeta } from '@/lib/reactions';
import { personName } from '@/lib/person-name';
import { profilePath } from '@/lib/profile-path';
import type { PostActivityLine as Line } from '@/lib/api/dehub/post-activity';

/** What the person did, in the words a live chat line uses. */
export function usePostActivityText() {
  const { t } = useTranslation();
  return useCallback((line: Line): string => {
    if (line.type === 'repost') return t('postActivity.reposted', { defaultValue: 'reposted this' });
    if (line.type === 'report') return t('postActivity.reported', { defaultValue: 'Someone reported this post' });
    const reaction = asReaction(line.reaction) ?? 'like';
    const weight = Math.max(1, Math.round(line.weight ?? 1));
    if (reaction === 'like') {
      return weight > 1
        ? t('postActivity.leftLikes', { defaultValue: 'left {{amount}} likes', amount: formatCount(weight) })
        : t('postActivity.liked', { defaultValue: 'liked this' });
    }
    const emoji = reactionMeta(reaction).emoji;
    return weight > 1
      ? t('postActivity.reactedWeighted', { defaultValue: 'reacted {{emoji}} x{{amount}}', emoji, amount: formatCount(weight) })
      : t('postActivity.reacted', { defaultValue: 'reacted {{emoji}}', emoji });
  }, [t]);
}

/**
 * One line of post activity inside the comments, drawn like a live chat
 * system line: small face, bold name, then what they did in muted ink.
 * A report has no name and no face, only a flag, so the reporter stays
 * anonymous.
 */
export const PostActivityLine = memo(function PostActivityLine({ line, compact = false }: { line: Line; compact?: boolean }) {
  const text = usePostActivityText()(line);
  const when = formatTimeAgo(line.at);
  const pad = compact ? 'py-1 px-1' : 'py-1.5';
  if (line.type === 'report') {
    return (
      <div data-post-activity="report" className={`flex items-center gap-3 ${pad}`}>
        <span className={`${compact ? 'w-6' : 'w-8'} flex justify-center flex-shrink-0`}>
          <Flag className="w-3.5 h-3.5 text-zinc-500" strokeWidth={2} aria-hidden />
        </span>
        <span className="flex-1 min-w-0 text-[13px] leading-5 text-zinc-400">{text}</span>
        {!compact && <span className="text-zinc-500 text-[12px] leading-5 flex-shrink-0">{when}</span>}
      </div>
    );
  }
  const person = { displayName: line.displayName, username: line.username };
  const who = personName(person, '');
  const face = line.avatarImageUrl ? buildAvatarUrl(line.address || '', line.avatarImageUrl) : undefined;
  const href = profilePath(line.username || line.address);
  return (
    <div data-post-activity={line.type} className={`flex items-center gap-3 ${pad}`}>
      <span className={`${compact ? 'w-6' : 'w-8'} flex justify-center flex-shrink-0`}>
        <Avatar className="w-6 h-6">
          {face && <AvatarImage src={face} className="object-cover" />}
          <AvatarFallback className="bg-zinc-700 text-white text-[10px]">{who[0]?.toUpperCase() || '?'}</AvatarFallback>
        </Avatar>
      </span>
      <span className="flex-1 min-w-0 text-[13px] leading-5 truncate">
        <Link to={href} className="font-semibold text-white hover:underline">
          <PersonName address={line.address} person={person} />
        </Link>
        <span className="text-zinc-400 ml-1.5">{text}</span>
      </span>
      {!compact && <span className="text-zinc-500 text-[12px] leading-5 flex-shrink-0">{when}</span>}
    </div>
  );
});
