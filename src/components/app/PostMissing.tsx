import { useTranslation } from 'react-i18next';
import { AppState } from '@/components/app/AppState';
import { LoadFailed } from '@/components/app/LoadFailed';

/**
 * Where a post link leads nowhere. Pass `onRetry` when we never got an answer
 * about the post: then it says it couldn't load, not that the post is gone.
 * The caller marks the page `data-empty-panes`, so the words stand on glass
 * over a picture theme and stay bare inside a card.
 */
export function PostMissing({ onRetry, onHome }: {
  onRetry?: () => unknown;
  /** The page has no bar of its own, so it needs a way out. */
  onHome?: () => void;
}) {
  const { t } = useTranslation();
  if (onRetry) return <LoadFailed onRetry={onRetry} size="page" />;
  return (
    <AppState
      icon="posts"
      size="page"
      title={t('copy.0a78f0f5908f', { defaultValue: 'Post not found' })}
      description={t('copy.cc0a24992143', { defaultValue: 'This post may have been removed or the link is incorrect.' })}
      primaryAction={onHome && { label: t('copy.4027386e8d11', { defaultValue: 'Go to feed' }), onClick: onHome }}
    />
  );
}
