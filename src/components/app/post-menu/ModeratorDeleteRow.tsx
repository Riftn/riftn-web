import { useTranslation } from 'react-i18next';
import Trash2 from '@/components/ui/cut-icons/delete';
import { useAuth } from '@/contexts/AuthContext';
import { isContentModerator } from '@/lib/content-moderator';

/** "Delete post" on somebody else's post, in a card's "..." drawer. Only a moderator sees it. */
export function ModeratorDeleteRow({ isOwn, tokenId, onSelect }: {
  isOwn: boolean;
  tokenId: number | string | null | undefined;
  onSelect: () => void;
}) {
  const { t } = useTranslation();
  const { walletAddress } = useAuth();
  if (isOwn || !(Number(tokenId) > 0) || !isContentModerator(walletAddress)) return null;
  return (
    <>
      <div className="border-t border-white/10 my-1" />
      <button
        type="button"
        data-moderator-delete
        onClick={onSelect}
        className="flex items-center gap-3 px-4 py-3 text-red-400 hover:bg-white/10 rounded-xl transition-colors text-left"
      >
        <Trash2 className="w-5 h-5" /> {t('postOptions.deletePost')}
      </button>
    </>
  );
}
