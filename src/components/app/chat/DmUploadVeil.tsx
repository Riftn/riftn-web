import { useEffect, useState, type ReactNode } from 'react';
import { X } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { MediaControlIcon } from '@/components/app/video/MediaControlIcon';
import { cancelDmUpload, useDmUploadProgress } from '@/lib/dm-upload-progress';
import '@/styles/dm-upload-veil.css';

/**
 * A photo or video you are sending: drawn straight away on your side, dimmed,
 * with a thin line filling along its bottom edge, the percent sent and an X to
 * cancel. When it lands the dim lifts and the line fades; the wrapper stays
 * mounted either way so the picture underneath never reloads.
 */
export function DmUploadVeil({ clientKey, sending, children }: { clientKey?: string; sending: boolean; children: ReactNode }) {
  const { t } = useTranslation();
  const percent = useDmUploadProgress(sending ? clientKey : undefined);
  // Kept on screen through the fade after the send lands.
  const [shown, setShown] = useState(sending);
  const [lastPercent, setLastPercent] = useState(0);
  useEffect(() => {
    if (sending) { setShown(true); return; }
    const id = window.setTimeout(() => setShown(false), 320);
    return () => window.clearTimeout(id);
  }, [sending]);
  useEffect(() => { if (percent != null) setLastPercent(percent); }, [percent]);

  // Once the bytes are up the server still files the message: hold the line full.
  const fill = sending ? (percent ?? lastPercent) : 100;
  const cancellable = sending && percent != null && percent < 100 && !!clientKey;
  return (
    <div className="dm-upload-veil" data-sending={sending || undefined}>
      {children}
      {shown && (
        <div className="dm-upload-veil__layer" data-on-media data-done={!sending || undefined} aria-hidden={!sending}>
          <span className="dm-upload-veil__tag" role="status">{`${fill}%`}</span>
          {cancellable && (
            <button
              type="button"
              className="dm-upload-veil__cancel"
              data-media-icon
              aria-label={t('messages.cancelUpload', { defaultValue: 'Cancel sending' })}
              onClick={(event) => { event.stopPropagation(); cancelDmUpload(clientKey!); }}
            >
              <MediaControlIcon icon={X} size={18} />
            </button>
          )}
          <span className="dm-upload-veil__track" data-dm-upload-line data-waiting={sending && fill >= 100 || undefined}>
            <span className="dm-upload-veil__fill" data-keep-white style={{ transform: `scaleX(${fill / 100})` }} />
          </span>
        </div>
      )}
    </div>
  );
}
