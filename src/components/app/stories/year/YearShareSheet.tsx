import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import Close from '@/components/ui/cut-icons/close';
import Link2 from '@/components/ui/cut-icons/link';
import ShareIcon from '@/components/ui/cut-icons/feedshare';
import { Switch } from '@/components/ui/switch';
import { shareYearCard } from './year-card';
import type { YearShare } from './year';

/**
 * Sharing one page of a year. The year itself stays private: this shows the
 * exact picture first, then hands it to the composer or the story maker, where
 * nothing goes out until they press Post or Share there.
 */
export function YearShareSheet({ slide, page, year, actions, onClose }: YearShare & { onClose: () => void }) {
  const { t } = useTranslation();
  const [file, setFile] = useState<File | null>(null);
  const [failed, setFailed] = useState(false);
  const [shown, setShown] = useState(actions.linkShown);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let alive = true;
    void actions.picture(slide).then(made => {
      if (!alive) return;
      if (made) setFile(made);
      else setFailed(true);
    });
    return () => { alive = false; };
  }, [actions, slide]);
  const preview = useMemo(() => (file ? URL.createObjectURL(file) : null), [file]);
  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview); }, [preview]);

  const elsewhere = !!file && (!!actions.elsewhere || !!navigator.canShare?.({ files: [file] }));
  const copy = async () => {
    try {
      await (actions.copy ? actions.copy(actions.link) : navigator.clipboard.writeText(actions.link));
      toast.success(t('stories.linkCopied', { defaultValue: 'Link copied' }));
    } catch {
      toast.error(t('year.copyFailed', { defaultValue: "Couldn't copy the link" }));
    }
  };
  const showLink = async (next: boolean) => {
    if (saving) return;
    setSaving(true);
    setShown(next);
    try {
      setShown(await actions.showLink(next));
    } catch {
      setShown(!next);
      toast.error(t('year.linkSaveFailed', { defaultValue: "Couldn't save that. Try again." }));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div data-year-share role="dialog" aria-label={t('year.shareTitle', { defaultValue: 'Share this page' })}>
      <header>
        <h2>{t('year.shareTitle', { defaultValue: 'Share this page' })}</h2>
        <button type="button" data-ys-close onClick={onClose} aria-label={t('common.close', { defaultValue: 'Close' })}><Close className="w-5 h-5" /></button>
      </header>
      <div data-ys-main>
        <div data-ys-picture aria-busy={!file && !failed}>
          {preview && <img src={preview} alt={t('year.sharePreview', { defaultValue: 'The picture that goes out' })} />}
          {failed && <p>{t('year.shareFailed', { defaultValue: "Couldn't make your picture. Try again." })}</p>}
        </div>
        <div data-ys-side>
          <p data-ys-note>{t('year.shareNote', { defaultValue: 'Your year is private. Only this picture goes out, and only after you check it.' })}</p>
          <button type="button" data-ys-key data-main disabled={!file} onClick={() => file && actions.post(file, page)}>{t('year.sharePost', { defaultValue: 'Share as post' })}</button>
          <button type="button" data-ys-key disabled={!file} onClick={() => file && actions.story(file, page)}>{t('year.shareStory', { defaultValue: 'Share as story' })}</button>
          <div data-ys-row>
            <button type="button" data-ys-key onClick={() => void copy()}><Link2 className="size-[18px]" />{t('year.copyLink', { defaultValue: 'Copy link' })}</button>
            {elsewhere && (
              <button type="button" data-ys-key onClick={() => void (actions.elsewhere ? actions.elsewhere(file) : shareYearCard(file, t('year.shareText', { year, defaultValue: 'My {{year}} on Riftn' })))}>
                <ShareIcon className="size-[18px]" />{t('year.shareMore', { defaultValue: 'More' })}
              </button>
            )}
          </div>
        </div>
      </div>
      <label data-ys-link>
        <span>
          <b>{t('year.linkPicture', { defaultValue: 'Show my name and picture on my link' })}</b>
          <small>{shown
            ? t('year.linkOn', { defaultValue: 'On. Turn it off to take the picture down.' })
            : t('year.linkOff', { defaultValue: 'Off. Your link shows a plain Riftn picture.' })}</small>
        </span>
        <Switch checked={shown} disabled={saving} onCheckedChange={next => void showLink(next)} />
      </label>
    </div>
  );
}
