/**
 * The preview behind "Screenshot post" and "Screenshot comment": the finished
 * picture first, then what to do with it. A bottom sheet on phones, a dialog
 * on desktop.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { Drawer, DrawerContent, DrawerHeader, DrawerTitle } from '@/components/ui/drawer';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Switch } from '@/components/ui/switch';
import { KitButton } from '@/components/app/page-kit/PageKit';
import { ButtonLoader } from '@/components/app/DeHubLoader';
import Download from '@/components/ui/cut-icons/download';
import Copy from '@/components/ui/cut-icons/copy';
import Share from '@/components/ui/cut-icons/share';
import { useAppTheme } from '@/contexts/ThemeContext';
import { useIsMobile } from '@/hooks/use-mobile';
import { isLightChoice } from '@/lib/theme-light';
import { trackShare } from '@/lib/analytics';
import { reportPostEvent } from '@/lib/api/dehub';
import { failureOf, loadPostShotEngine, type PostShot, type PostShotFailure } from '@/lib/post-shot-engine';
import { closePostShot, usePostShotRequest, type PostShotRequest } from '@/lib/post-shot';

interface Ready { file: File; url: string; width: number; height: number }

function loadFrame(source?: string): Promise<HTMLImageElement | undefined> {
  if (!source) return Promise.resolve(undefined);
  return new Promise((resolve) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => resolve(undefined);
    image.src = source;
  });
}

const isIphone = () => /iP(hone|ad|od)/.test(navigator.userAgent) || (/Mac/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);

export default function PostShotSheet() {
  const request = usePostShotRequest();
  // Kept after closing, so the picture stays put while the sheet slides away.
  const [last, setLast] = useState<PostShotRequest | null>(request);
  useEffect(() => { if (request) setLast(request); }, [request]);
  const phone = useIsMobile();
  const { t } = useTranslation();
  const shown = request ?? last;
  if (!shown) return null;

  const title = shown.commentId ? t('postShot.comment', 'Screenshot comment') : t('postShot.post', 'Screenshot post');
  const onOpenChange = (open: boolean) => { if (!open) closePostShot(); };
  const body = <PostShotBody key={shown.seq} request={shown} phone={phone} />;
  return phone ? (
    <Drawer open={!!request} onOpenChange={onOpenChange}>
      <DrawerContent scrollable column glass data-post-shot data-no-navigate className="px-4 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
        <DrawerHeader className="px-0 pb-4 pt-3 text-left">
          <DrawerTitle className="text-left text-[17px] font-bold">{title}</DrawerTitle>
        </DrawerHeader>
        {body}
      </DrawerContent>
    </Drawer>
  ) : (
    <Dialog open={!!request} onOpenChange={onOpenChange}>
      <DialogContent data-post-shot data-no-navigate className="gap-4 p-5 sm:max-w-[560px]">
        <DialogHeader className="text-left">
          <DialogTitle className="text-[17px] font-bold">{title}</DialogTitle>
          <DialogDescription className="sr-only">{t('postShot.preview', 'Preview of the picture')}</DialogDescription>
        </DialogHeader>
        {body}
      </DialogContent>
    </Dialog>
  );
}

function PostShotBody({ request, phone }: { request: PostShotRequest; phone: boolean }) {
  const { t } = useTranslation();
  const { themeChoice } = useAppTheme();
  const light = isLightChoice(themeChoice);
  const [showPost, setShowPost] = useState(true);
  const [ready, setReady] = useState<Ready | null>(null);
  const [failure, setFailure] = useState<PostShotFailure | null>(null);
  const [attempt, setAttempt] = useState(0);
  const shot = useRef<Promise<PostShot> | null>(null);
  const isComment = !!request.commentId;

  useEffect(() => {
    let cancelled = false;
    setFailure(null);
    (async () => {
      const engine = await loadPostShotEngine();
      shot.current ??= engine.loadShot(request.tokenId, request.commentId);
      const canvas = await engine.drawShot(await shot.current, {
        theme: light ? 'light' : 'dark',
        showPost,
        frame: await loadFrame(request.frame),
        labels: { quoteGone: t('postShot.quoteGone', 'This post is no longer available') },
      });
      const blob = await engine.shotBlob(canvas);
      if (cancelled) return;
      const file = new File([blob], `riftn-${isComment ? 'comment' : 'post'}-${request.commentId ?? request.tokenId}.png`, { type: 'image/png' });
      setReady({ file, url: URL.createObjectURL(blob), width: canvas.width, height: canvas.height });
    })().catch((error) => {
      if (cancelled) return;
      shot.current = null;
      setReady(null);
      setFailure(failureOf(error));
    });
    return () => { cancelled = true; };
  }, [request, light, showPost, attempt, isComment, t]);
  useEffect(() => () => { if (ready) URL.revokeObjectURL(ready.url); }, [ready]);

  const canShareFile = useMemo(() => {
    try { return !!ready && !!navigator.canShare?.({ files: [ready.file] }); } catch { return false; }
  }, [ready]);
  const canCopy = typeof ClipboardItem !== 'undefined' && !!navigator.clipboard?.write;

  const done = useCallback((how: string) => {
    trackShare(`screenshot_${how}`, { kind: isComment ? 'comment' : 'post' });
    if (!isComment) reportPostEvent(request.tokenId, 'share');
  }, [isComment, request.tokenId]);

  const share = useCallback(async (how: string) => {
    if (!ready) return;
    try {
      await navigator.share({ files: [ready.file] });
      done(how);
    } catch (error) {
      if ((error as Error)?.name !== 'AbortError') toast.error(t('postShot.shareFailed', "Couldn't open the share screen"));
    }
  }, [ready, done, t]);

  const download = useCallback(() => {
    if (!ready) return;
    const link = document.createElement('a');
    link.href = ready.url;
    link.download = ready.file.name;
    link.click();
    toast.success(t('postShot.saved', 'Picture saved'));
    done('save');
  }, [ready, done, t]);

  const copy = useCallback(async () => {
    if (!ready) return;
    try {
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': ready.file })]);
      toast.success(t('postShot.copied', 'Picture copied'));
      done('copy');
    } catch {
      toast.error(t('postShot.copyFailed', "Couldn't copy the picture"));
    }
  }, [ready, done, t]);

  // On an iPhone only the phone's own share screen can put a picture in Photos ("Save Image").
  const save = phone && canShareFile && isIphone() ? () => void share('save') : download;
  const message = failure && {
    restricted: t('postShot.restricted', "This post isn't open to everyone, so it can't be made into a picture."),
    photo: t('postShot.photoFailed', "A photo in this post didn't load, so the picture wasn't made. Check your connection and try again."),
    long: t('postShot.tooLong', 'This post is too long to fit in one picture.'),
    unavailable: t('postShot.failed', "Couldn't make the picture. Try again."),
  }[failure];

  return (
    <div className="flex min-h-0 flex-col gap-4">
      <div
        data-post-shot-preview
        aria-busy={!ready && !failure}
        className="flex max-h-[52dvh] min-h-[180px] flex-col overflow-y-auto overscroll-contain rounded-xl"
      >
        {ready ? (
          <img
            src={ready.url}
            width={ready.width}
            height={ready.height}
            alt={isComment ? t('postShot.commentAlt', 'Picture of the comment') : t('postShot.postAlt', 'Picture of the post')}
            className="my-auto h-auto w-full shrink-0"
          />
        ) : failure ? (
          <div role="alert" className="m-auto flex max-w-[320px] flex-col items-center gap-3 px-3 py-6 text-center text-[15px] leading-snug">
            <p>{message}</p>
            {(failure === 'photo' || failure === 'unavailable') && (
              <KitButton variant="quiet" onClick={() => setAttempt((value) => value + 1)}>{t('common.tryAgain', 'Try again')}</KitButton>
            )}
          </div>
        ) : (
          <div className="m-auto"><ButtonLoader size={36} /></div>
        )}
      </div>

      {isComment && failure !== 'restricted' && (
        <label className="flex min-h-11 cursor-pointer items-center justify-between gap-4 px-1 text-[15px] font-medium">
          {t('postShot.showPost', 'Show the original post')}
          <Switch checked={showPost} onCheckedChange={setShowPost} />
        </label>
      )}

      {!failure && (
        <div data-post-shot-actions className="grid grid-cols-2 gap-2">
          <KitButton disabled={!ready} onClick={save}>
            <Download className="h-4 w-4 shrink-0" />
            {phone ? t('postShot.saveToPhotos', 'Save to photos') : t('common.download', 'Download')}
          </KitButton>
          {phone && (canShareFile || !canCopy) ? (
            <KitButton variant="quiet" disabled={!canShareFile} onClick={() => void share('share')}>
              <Share className="h-4 w-4 shrink-0" />
              {t('postOptions.share', 'Share')}
            </KitButton>
          ) : (
            <KitButton variant="quiet" disabled={!ready || !canCopy} onClick={() => void copy()}>
              <Copy className="h-4 w-4 shrink-0" />
              {t('postOptions.copyImage', 'Copy image')}
            </KitButton>
          )}
        </div>
      )}
    </div>
  );
}
