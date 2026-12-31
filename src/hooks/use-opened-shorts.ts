/**
 * Posts opened inside the full-screen viewer: a mature one uncovered, a paid
 * one unlocked. They stay open until the viewer closes, and never lead out of
 * the feed.
 */
import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { getNFTInfo } from '@/lib/api/dehub/feed';
import { matureSlideForReveal } from '@/lib/short-video';
import { toOpenedShort } from '@/lib/profile-reel';
import { useMatureContent } from '@/hooks/use-mature-content';
import { useMatureWarning } from '@/lib/mature-warning-pref';
import type { ShortVideo } from '@/types/feed.types';

/** `true`: show the slide its row already carries. */
type Opened = ReadonlyMap<string, ShortVideo | true>;
const NONE: Opened = new Map();

export function useOpenedShorts(kidsMode: boolean) {
  const { t } = useTranslation();
  const { showMatureContent } = useMatureContent();
  const [warnFirst] = useMatureWarning();
  const [opened, setOpened] = useState<Opened>(NONE);
  const [opening, setOpening] = useState<string | null>(null);
  useEffect(() => { if (kidsMode) setOpened(NONE); }, [kidsMode]);

  const open = useCallback((short: ShortVideo, unlocked = false) => {
    const { id } = short;
    const show = (slide: ShortVideo | true) => setOpened(was => new Map(was).set(id, slide));
    if (!unlocked && matureSlideForReveal(short)) return show(true);
    // Not in the row we were given, or only served once it is paid for.
    setOpening(id);
    const load = async (tries: number): Promise<ShortVideo> => {
      try {
        const slide = toOpenedShort(await getNFTInfo(id), unlocked);
        if (slide) return slide;
      } catch (error) { if (!tries) throw error; }
      if (!tries) throw new Error('closed');
      await new Promise(done => setTimeout(done, 1500));
      return load(tries - 1);
    };
    // A payment can land a moment before the post says so.
    void load(unlocked ? 2 : 0).then(show)
      .catch(() => toast.error(t('toasts.not_available_for_this_post', { defaultValue: 'Not available for this post' })))
      .finally(() => setOpening(now => (now === id ? null : now)));
  }, [t]);

  return { opened, opening, open, showMature: showMatureContent && !warnFirst && !kidsMode };
}
