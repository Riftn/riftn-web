import { forwardRef, type CSSProperties, type ReactNode } from 'react';
import { dropZeroCounts } from '@/lib/drop-zero-counts';
import { useTranslation } from 'react-i18next';
import { AlertCircle, Check, ChevronDown, Download, RotateCcw, X } from 'lucide-react';
import { downloadFraction, isActiveDownload, isRunningDownload, type DownloadItem } from '@/lib/downloads/store';
import './download-dock.css';

/**
 * The download dock's two looks, drawn from a list of items so the state
 * gallery can show every state without touching the live store.
 */
export interface DownloadViewProps {
  items: DownloadItem[];
  /** Draw in place instead of fixed to the viewport (state gallery). */
  inline?: boolean;
  onClose?: () => void;
  onCancel?: (id: string) => void;
  onRetry?: (id: string) => void;
  onOpen?: (item: DownloadItem) => void;
  /** Phones: open the list of every download. */
  onShowAll?: () => void;
  style?: CSSProperties;
  className?: string;
}

const MB = 1024 * 1024;
export const formatMb = (bytes: number) => {
  const value = bytes / MB;
  return value < 10 ? value.toFixed(1) : String(Math.round(value));
};
const toPercent = (fraction: number) => Math.round(Math.max(0, Math.min(1, fraction)) * 100);

/** The percent to show, or null while there is nothing to measure yet. */
function shownPercent(item: DownloadItem): number | null {
  if (item.state === 'done') return 100;
  if (item.state === 'failed' || item.state === 'waiting') return null;
  return item.total > 0 ? toPercent(item.received / item.total) : null;
}

function useTimeLeft() {
  const { t } = useTranslation();
  return (item: DownloadItem): string | null => {
    if (item.state !== 'saving' || !item.savingStartedAt || item.total <= 0 || item.received <= 0) return null;
    const elapsed = (Date.now() - item.savingStartedAt) / 1000;
    if (elapsed < 0.5) return null;
    const rate = item.received / elapsed;
    const seconds = Math.max(1, Math.ceil((item.total - item.received) / rate));
    if (!Number.isFinite(seconds)) return null;
    return seconds < 60
      ? t('downloads.secondsLeft', { seconds, defaultValue: '{{seconds}}s left' })
      : t('downloads.minutesLeft', { minutes: Math.ceil(seconds / 60), defaultValue: '{{minutes}} min left' });
  };
}

/** A saved video opens from anywhere on its row; the Open button stays for keyboards. */
function openRow(item: DownloadItem, onOpen?: (item: DownloadItem) => void) {
  return item.openUrl && onOpen ? { onClick: () => onOpen(item), style: { cursor: 'pointer' } } : {};
}

function Thumb({ src, size }: { src?: string | null; size: 24 | 48 }) {
  const cls = `dl-thumb dl-thumb-${size}`;
  return src
    ? <img src={src} alt="" loading="lazy" decoding="async" draggable={false} className={cls} />
    : <span aria-hidden="true" className={cls} />;
}

// ── Desktop tray ─────────────────────────────────────────────────────────

export const DownloadTray = forwardRef<HTMLDivElement, DownloadViewProps>(function DownloadTray(
  { items, inline, onClose, onCancel, onRetry, onOpen, style, className },
  ref,
) {
  const { t } = useTranslation();
  const timeLeft = useTimeLeft();
  const running = items.filter(isRunningDownload).length;
  const waiting = items.filter((item) => item.state === 'waiting').length;
  const failed = items.filter((item) => item.state === 'failed').length;
  const status = running + waiting > 0
    ? waiting > 0
      ? dropZeroCounts(t('downloads.savingWaiting', { saving: running, waiting, defaultValue: '{{saving}} saving · {{waiting}} waiting' }))
      : t('downloads.saving', { count: running, defaultValue: '{{count}} saving' })
    : failed > 0
      ? t('downloads.failedStatus', { count: failed, defaultValue: '{{count}} failed' })
      : t('downloads.doneStatus', { defaultValue: 'Done' });

  return (
    <div
      ref={ref}
      role="region"
      aria-label={t('downloads.title', { defaultValue: 'Downloads' })}
      data-download-tray=""
      data-inline={inline ? '' : undefined}
      className={`dl-dock dl-glass dl-tray${className ? ` ${className}` : ''}`}
      style={style}
    >
      <div className="dl-tray-head">
        <Download className="dl-ink" width={16} height={16} strokeWidth={2} aria-hidden="true" />
        <div className="dl-tray-title dl-ink dl-ell">{t('downloads.title', { defaultValue: 'Downloads' })}</div>
        <div className="dl-tray-status dl-muted dl-ell" aria-live="polite">{status}</div>
        {onClose && (
          <button type="button" className="dl-icon-btn" onClick={onClose} aria-label={t('downloads.close', { defaultValue: 'Close downloads' })} title={t('downloads.close', { defaultValue: 'Close downloads' })}>
            <X width={14} height={14} strokeWidth={2} aria-hidden="true" />
          </button>
        )}
      </div>
      {items.map((item) => {
        const percent = shownPercent(item);
        if (item.state === 'done') {
          return (
            <div key={item.id} className="dl-row" data-download-row="done" {...openRow(item, onOpen)}>
              <Thumb src={item.thumb} size={48} />
              <div style={{ flex: 1, minWidth: 0 }}>
                <div className="dl-row-title dl-ink dl-ell">{item.title}</div>
                <div className="dl-row-sub dl-muted" style={{ marginTop: 4 }}>
                  <Check className="dl-ink" width={13} height={13} strokeWidth={2.4} aria-hidden="true" />
                  <span className="dl-ell">
                    {item.bytes
                      ? t('downloads.savedSize', { size: formatMb(item.bytes), defaultValue: 'Saved to downloads · {{size}} MB' })
                      : t('downloads.savedTo', { defaultValue: 'Saved to downloads' })}
                  </span>
                </div>
              </div>
              {item.openUrl && onOpen && (
                <button type="button" className="dl-quiet" onClick={(e) => { e.stopPropagation(); onOpen(item); }}>{t('downloads.open', { defaultValue: 'Open' })}</button>
              )}
            </div>
          );
        }
        if (item.state === 'failed') {
          const at = toPercent(item.failedAt ?? 0);
          return (
            <div key={item.id} className="dl-row" data-download-row="failed">
              <Thumb src={item.thumb} size={48} />
              <div style={{ flex: 1, minWidth: 0 }}>
                <div className="dl-row-title dl-ink dl-ell">{item.title}</div>
                <div className="dl-bar" data-failed="">
                  <div className="dl-bar-fill" style={{ width: `${at}%` }} />
                </div>
                <div className="dl-row-sub dl-red" style={{ fontWeight: 600 }}>
                  <span className="dl-ell">
                    {at > 0
                      ? t('downloads.lostAt', { percent: at, defaultValue: 'Connection lost at {{percent}}%' })
                      : t('downloads.failed', { defaultValue: 'Couldn’t save the video' })}
                  </span>
                </div>
              </div>
              {onRetry && (
                <button type="button" className="dl-quiet" onClick={() => onRetry(item.id)}>
                  <RotateCcw width={14} height={14} strokeWidth={2} aria-hidden="true" />
                  {t('downloads.retry', { defaultValue: 'Retry' })}
                </button>
              )}
            </div>
          );
        }
        const left = timeLeft(item);
        const sub = item.state === 'waiting'
          ? t('downloads.waiting', { defaultValue: 'Waiting' })
          : item.state === 'saving' && item.total > 0
            ? t('downloads.sizeOf', { received: formatMb(item.received), total: formatMb(item.total), defaultValue: '{{received}} of {{total}} MB' }) + (left ? ` · ${left}` : '')
            : t('downloads.preparing', { defaultValue: 'Getting it ready' });
        return (
          <div key={item.id} className="dl-row" data-download-row={item.state}>
            <Thumb src={item.thumb} size={48} />
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ display: 'flex', gap: 8, alignItems: 'baseline' }}>
                <div className="dl-row-title dl-ink dl-ell">{item.title}</div>
                {percent !== null && <div className="dl-row-pct dl-ink">{percent}%</div>}
              </div>
              <div
                className="dl-bar"
                role="progressbar"
                aria-label={item.title}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={percent ?? undefined}
              >
                <div className="dl-bar-fill" style={{ width: `${toPercent(downloadFraction(item))}%` }} />
              </div>
              <div className="dl-row-sub dl-muted"><span className="dl-ell">{sub}</span></div>
            </div>
            {onCancel && (
              <button type="button" className="dl-icon-btn dl-row-cancel" onClick={() => onCancel(item.id)} aria-label={t('downloads.cancel', { defaultValue: 'Cancel download' })} title={t('downloads.cancel', { defaultValue: 'Cancel download' })}>
                <X width={14} height={14} strokeWidth={2} aria-hidden="true" />
              </button>
            )}
          </div>
        );
      })}
    </div>
  );
});

// ── Phone strip ──────────────────────────────────────────────────────────

export type StripMode = 'single' | 'several' | 'done' | 'failed';

export function stripMode(items: DownloadItem[]): StripMode {
  const active = items.filter(isActiveDownload).length;
  if (active === 0) return items.some((item) => item.state === 'failed') ? 'failed' : 'done';
  return items.length === 1 ? 'single' : 'several';
}

export const DownloadStrip = forwardRef<HTMLDivElement, DownloadViewProps>(function DownloadStrip(
  { items, inline, onClose, onCancel, onRetry, onOpen, onShowAll, style, className },
  ref,
) {
  const { t } = useTranslation();
  const mode = stripMode(items);
  const failedItems = items.filter((item) => item.state === 'failed');
  const fraction = mode === 'failed'
    ? failedItems[0]?.failedAt ?? 0
    : mode === 'done'
      ? 1
      : items.reduce((sum, item) => sum + downloadFraction(item), 0) / Math.max(1, items.length);
  const percent = toPercent(fraction);
  const width = `${percent}%`;
  const first = items[0];
  const openable = [...items].reverse().find((item) => item.state === 'done' && item.openUrl);

  let content: ReactNode = null;
  if (mode === 'single' && first) {
    const measured = shownPercent(first);
    const label = first.state === 'waiting' || (first.state === 'preparing' && first.total === 0)
      ? t('downloads.preparingTitle', { title: first.title, defaultValue: 'Getting “{{title}}” ready' })
      : t('downloads.savingTitle', { title: first.title, defaultValue: 'Saving “{{title}}”' });
    content = (
      <>
        <Thumb src={first.thumb} size={24} />
        <div className="dl-strip-text dl-ink dl-ell">{label}</div>
        {measured !== null && <div className="dl-strip-pct dl-ink">{measured}%</div>}
        {onCancel && (
          <button type="button" className="dl-icon-btn" onClick={() => onCancel(first.id)} aria-label={t('downloads.cancel', { defaultValue: 'Cancel download' })}>
            <X width={14} height={14} strokeWidth={2} aria-hidden="true" />
          </button>
        )}
      </>
    );
  } else if (mode === 'several') {
    const left = items.filter(isActiveDownload).length;
    content = (
      <>
        <Download className="dl-ink" width={15} height={15} strokeWidth={2} aria-hidden="true" style={{ position: 'relative', marginLeft: 4, flexShrink: 0 }} />
        <div className="dl-strip-text dl-ink dl-ell">
          {t('downloads.savingMany', { count: items.length, left, defaultValue: 'Saving {{count}} videos · {{left}} left' })}
        </div>
        <div className="dl-strip-pct dl-ink">{percent}%</div>
        {onShowAll && (
          <button type="button" className="dl-icon-btn" onClick={onShowAll} aria-label={t('downloads.showAll', { defaultValue: 'Show all downloads' })} aria-haspopup="dialog">
            <ChevronDown width={14} height={14} strokeWidth={2.2} aria-hidden="true" />
          </button>
        )}
      </>
    );
  } else if (mode === 'done') {
    content = (
      <>
        <Check className="dl-ink" width={15} height={15} strokeWidth={2.4} aria-hidden="true" style={{ position: 'relative', marginLeft: 6, flexShrink: 0 }} />
        <div className="dl-strip-text dl-ink dl-ell">{t('downloads.savedTo', { defaultValue: 'Saved to downloads' })}</div>
        {openable && onOpen && (
          <button type="button" className="dl-quiet" onClick={() => onOpen(openable)}>{t('downloads.open', { defaultValue: 'Open' })}</button>
        )}
      </>
    );
  } else {
    content = (
      <>
        <AlertCircle className="dl-red" width={15} height={15} strokeWidth={2} aria-hidden="true" style={{ position: 'relative', marginLeft: 6, flexShrink: 0 }} />
        <div className="dl-strip-text dl-ink dl-ell">{t('downloads.failed', { defaultValue: 'Couldn’t save the video' })}</div>
        {onRetry && (
          <button type="button" className="dl-quiet" onClick={() => failedItems.forEach((item) => onRetry(item.id))}>
            <RotateCcw width={13} height={13} strokeWidth={2} aria-hidden="true" />
            {t('downloads.retry', { defaultValue: 'Retry' })}
          </button>
        )}
        {onClose && (
          <button type="button" className="dl-icon-btn" onClick={onClose} aria-label={t('downloads.close', { defaultValue: 'Close downloads' })}>
            <X width={14} height={14} strokeWidth={2} aria-hidden="true" />
          </button>
        )}
      </>
    );
  }

  return (
    <div
      ref={ref}
      role="region"
      aria-label={t('downloads.title', { defaultValue: 'Downloads' })}
      data-download-strip={mode}
      data-inline={inline ? '' : undefined}
      data-failed={mode === 'failed' ? '' : undefined}
      className={`dl-dock dl-glass dl-strip${className ? ` ${className}` : ''}`}
      style={style}
    >
      <div className="dl-strip-fill" style={{ width }} aria-hidden="true" />
      <div className="dl-strip-line" style={{ width }} aria-hidden="true" />
      {content}
    </div>
  );
});

// ── Phone list (several downloads) ───────────────────────────────────────

export function DownloadSheetList({ items, onCancel, onRetry, onOpen }: Pick<DownloadViewProps, 'items' | 'onCancel' | 'onRetry' | 'onOpen'>) {
  const { t } = useTranslation();
  const timeLeft = useTimeLeft();
  return (
    <div className="dl-dock" data-download-sheet="">
      {items.map((item) => {
        const percent = shownPercent(item);
        const at = toPercent(item.failedAt ?? 0);
        const left = timeLeft(item);
        const sub = item.state === 'done'
          ? (item.bytes ? t('downloads.savedSize', { size: formatMb(item.bytes), defaultValue: 'Saved to downloads · {{size}} MB' }) : t('downloads.savedTo', { defaultValue: 'Saved to downloads' }))
          : item.state === 'failed'
            ? (at > 0 ? t('downloads.lostAt', { percent: at, defaultValue: 'Connection lost at {{percent}}%' }) : t('downloads.failed', { defaultValue: 'Couldn’t save the video' }))
            : item.state === 'waiting'
              ? t('downloads.waiting', { defaultValue: 'Waiting' })
              : item.state === 'saving' && item.total > 0
                ? t('downloads.sizeOf', { received: formatMb(item.received), total: formatMb(item.total), defaultValue: '{{received}} of {{total}} MB' }) + (left ? ` · ${left}` : '')
                : t('downloads.preparing', { defaultValue: 'Getting it ready' });
        return (
          <div key={item.id} className="dl-sheet-row" {...(item.state === 'done' ? openRow(item, onOpen) : {})}>
            <Thumb src={item.thumb} size={48} />
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ display: 'flex', gap: 8, alignItems: 'baseline' }}>
                <div className="dl-row-title dl-ink dl-ell">{item.title}</div>
                {percent !== null && item.state !== 'done' && <div className="dl-row-pct dl-ink">{percent}%</div>}
              </div>
              {item.state !== 'done' && (
                <div className="dl-bar" data-failed={item.state === 'failed' ? '' : undefined}>
                  <div className="dl-bar-fill" style={{ width: `${toPercent(downloadFraction(item))}%` }} />
                </div>
              )}
              <div className={`dl-row-sub ${item.state === 'failed' ? 'dl-red' : 'dl-muted'}`} style={item.state === 'done' ? { marginTop: 4 } : undefined}>
                {item.state === 'done' && <Check className="dl-ink" width={13} height={13} strokeWidth={2.4} aria-hidden="true" />}
                <span className="dl-ell">{sub}</span>
              </div>
            </div>
            {item.state === 'failed' && onRetry && (
              <button type="button" className="dl-quiet" onClick={() => onRetry(item.id)}>
                <RotateCcw width={14} height={14} strokeWidth={2} aria-hidden="true" />
                {t('downloads.retry', { defaultValue: 'Retry' })}
              </button>
            )}
            {item.state === 'done' && item.openUrl && onOpen && (
              <button type="button" className="dl-quiet" onClick={(e) => { e.stopPropagation(); onOpen(item); }}>{t('downloads.open', { defaultValue: 'Open' })}</button>
            )}
            {isActiveDownload(item) && onCancel && (
              <button type="button" className="dl-icon-btn" onClick={() => onCancel(item.id)} aria-label={t('downloads.cancel', { defaultValue: 'Cancel download' })}>
                <X width={14} height={14} strokeWidth={2} aria-hidden="true" />
              </button>
            )}
          </div>
        );
      })}
    </div>
  );
}
