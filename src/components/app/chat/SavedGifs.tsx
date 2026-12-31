/**
 * The Save GIF row for message and comment menus, and the Saved tab's grid in
 * the GIF picker. The list lives in lib/saved-gifs; every change here also goes
 * to the account, so it follows the person to the app and their other devices.
 */
import { useCallback, useContext, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ImagePlus, X } from 'lucide-react';
import { toast } from 'sonner';

import { AuthContext } from '@/contexts/AuthContext';
import { useUserPreferences } from '@/contexts/UserPreferencesContext';
import { outsideImage } from '@/lib/outside-image';
import { SAVED_GIFS_MAX, SAVED_GIFS_PREF_KEY, readSavedGifs, useSavedGifs, writeSavedGifs } from '@/lib/saved-gifs';

function useWriteSavedGifs() {
  const prefs = useUserPreferences();
  return useCallback((list: readonly string[]) => {
    const saved = writeSavedGifs(list);
    prefs?.setPref(SAVED_GIFS_PREF_KEY, [...saved]);
  }, [prefs]);
}

/** Builds the menu row for one GIF. Null when there is no GIF or nobody is signed in. */
export function useSaveGifAction() {
  const { t } = useTranslation();
  const signedIn = !!useContext(AuthContext)?.isAuthenticated;
  const write = useWriteSavedGifs();
  return (url: string | null | undefined) => {
    if (!signedIn || !url || !/^https:\/\//i.test(url)) return null;
    const saved = readSavedGifs().includes(url);
    return {
      key: 'save-gif',
      icon: saved ? <X /> : <ImagePlus />,
      label: saved ? t('savedGifs.remove', { defaultValue: 'Remove saved GIF' }) : t('savedGifs.save', { defaultValue: 'Save GIF' }),
      onSelect: () => {
        const list = readSavedGifs();
        if (saved) {
          write(list.filter((item) => item !== url));
          toast.success(t('savedGifs.removed', { defaultValue: 'Removed from saved GIFs' }));
        } else if (list.length >= SAVED_GIFS_MAX) {
          toast.error(t('savedGifs.full', { defaultValue: 'You can save {{max}} GIFs. Remove one first.', max: SAVED_GIFS_MAX }));
        } else {
          write([url, ...list]);
          toast.success(t('savedGifs.added', { defaultValue: 'GIF saved' }));
        }
      },
    };
  };
}

/** The Saved tab: tap a GIF to send it, Edit to take some off. */
export function SavedGifsPanel({ onSelect }: { onSelect: (url: string) => void }) {
  const { t } = useTranslation();
  const gifs = useSavedGifs();
  const write = useWriteSavedGifs();
  const [editing, setEditing] = useState(false);

  if (!gifs.length) {
    return (
      <p data-saved-gifs="empty" className="px-6 py-10 text-center text-xs leading-relaxed text-zinc-400">
        {t('savedGifs.empty', { defaultValue: 'No saved GIFs yet. Hold or right-click a GIF in a message or comment, then choose Save GIF.' })}
      </p>
    );
  }
  return (
    <div data-saved-gifs>
      <div className="grid max-h-72 grid-cols-2 gap-2 overflow-y-auto p-2">
        {gifs.map((url) => (
          <button
            key={url}
            type="button"
            aria-label={editing ? t('savedGifs.remove', { defaultValue: 'Remove saved GIF' }) : t('emojiPicker.tabGif', 'GIF')}
            onClick={() => (editing ? write(gifs.filter((item) => item !== url)) : onSelect(url))}
            className="relative aspect-[4/3] overflow-hidden rounded-lg transition-all [@media(hover:hover)]:hover:ring-2 [@media(hover:hover)]:hover:ring-white"
          >
            <img src={outsideImage(url)} alt="" loading="lazy" className="h-full w-full object-contain" />
            {editing && (
              <span data-keep-dark className="absolute inset-0 flex items-start justify-end bg-black/40 p-1.5 text-white">
                <X className="h-5 w-5" />
              </span>
            )}
          </button>
        ))}
      </div>
      <div className="flex justify-end border-t border-white/10 p-1">
        <button
          type="button"
          onClick={() => setEditing(!editing)}
          className="h-8 rounded-md px-2.5 text-xs font-medium text-zinc-400 [@media(hover:hover)]:hover:text-white"
        >
          {editing ? t('common.done', { defaultValue: 'Done' }) : t('common.edit', { defaultValue: 'Edit' })}
        </button>
      </div>
    </div>
  );
}
