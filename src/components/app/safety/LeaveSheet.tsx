/** "You're leaving Riftn": the real address, what we know about it, and the choice. */
import { useEffect, useState } from 'react';
import { FilesSheet } from '@/components/app/files/MyFilesParts';
import { Switch } from '@/components/ui/switch';
import { checkLink, type LinkCheck } from '@/lib/api/dehub/safety';
import { hasLookalikeLetters, isDownloadLink, isShortLink, rememberSite } from '@/lib/outside-links';
import { openSafetyReport } from '@/lib/file-safety';
import { useSafetyCopy } from '@/lib/safety-copy';
import { KIT_BOX, SafetyLine } from './SafetyLine';

/** Long enough for an answer, short enough that a slow check never holds anybody up. */
const WAIT_MS = 2_500;

export default function LeaveSheet({ url, onClose }: { url: URL; onClose: () => void }) {
  const tx = useSafetyCopy();
  const [check, setCheck] = useState<LinkCheck | null | undefined>(undefined);
  const [always, setAlways] = useState(false);

  useEffect(() => {
    let live = true;
    // A late answer still counts: the sheet turns red if it is bad.
    const timer = setTimeout(() => { if (live) setCheck((c) => c ?? null); }, WAIT_MS);
    void checkLink(url.href).then((c) => { if (live) setCheck(c); });
    return () => { live = false; clearTimeout(timer); };
  }, [url]);

  const site = url.hostname.replace(/^www\./, '');
  const danger = check?.state === 'danger';
  const program = check?.state === 'program';
  const stop = danger || program;
  const saves = isDownloadLink(url) || !!check?.download;
  const short = isShortLink(url);
  const hidden = hasLookalikeLetters(url);
  const named = !!(url.username || url.password);

  return (
    <FilesSheet
      open
      front
      onOpenChange={(open) => { if (!open) onClose(); }}
      title={danger ? tx('dangerTitle') : program ? tx('programTitle') : tx('leaveTitle')}
      subtitle={stop ? undefined : tx('leaveBody')}
    >
      <div data-leave-sheet={check === undefined ? 'checking' : check?.state ?? 'unknown'}>
        <div className="rounded-xl p-3" style={KIT_BOX}>
          <p className="break-words text-[17px] font-semibold leading-tight text-white [overflow-wrap:anywhere]" dir="ltr">{site}</p>
          <p className="mt-1 max-h-[4.2em] overflow-y-auto text-[13px] leading-[1.4] text-zinc-400 [overflow-wrap:anywhere]" dir="ltr">{url.href}</p>
        </div>

        {danger ? (
          <>
            <SafetyLine tone="stop">{tx(check.reason === 'google' ? 'dangerGoogle' : check.reason === 'reported' ? 'dangerReported' : 'dangerListed')}</SafetyLine>
            {check.reason === 'google' && (
              <a href="https://cloud.google.com/web-risk/docs/advisory" target="_blank" rel="noopener noreferrer" data-safe-link className="ml-[26px] mt-1 inline-block text-[13px] text-zinc-400 underline underline-offset-2">{tx('googleNotice')}</a>
            )}
          </>
        ) : program ? (
          <SafetyLine tone="stop">{tx('programBody')}</SafetyLine>
        ) : (
          <>
            {check === undefined ? <SafetyLine tone="wait">{tx('checkingSite')}</SafetyLine>
              : check ? <SafetyLine tone="ok">{tx('siteNotListed')}</SafetyLine>
              : <SafetyLine tone="plain">{tx('siteUnknown')}</SafetyLine>}
            {named && <SafetyLine tone="care">{tx('signInNote')}</SafetyLine>}
            {hidden && <SafetyLine tone="care">{tx('lookalikeNote')}</SafetyLine>}
            {short && <SafetyLine tone="care">{tx('shortNote')}</SafetyLine>}
            {saves && <SafetyLine tone="care">{tx('downloadNote')} {tx('fileBody')}</SafetyLine>}
          </>
        )}

        {!stop && !saves && !short && !hidden && !named && (
          <label className="mt-4 flex min-h-[44px] items-center justify-between gap-3">
            <span className="min-w-0 text-[14px] text-white [overflow-wrap:anywhere]">{tx('alwaysOpen', { site })}</span>
            <Switch checked={always} onCheckedChange={setAlways} />
          </label>
        )}

        <div className="mt-4 flex gap-2">
          <button type="button" data-kit-button={stop ? 'primary' : 'quiet'} className="flex-1" onClick={onClose}>{tx('goBack')}</button>
          {!stop && (check === undefined ? (
            <button type="button" data-kit-button="primary" className="flex-1" disabled>{tx('openSite')}</button>
          ) : (
            <a
              href={url.href}
              target="_blank"
              rel="noopener noreferrer nofollow ugc"
              data-safe-link
              data-kit-button="primary"
              className="flex flex-1 items-center justify-center"
              onClick={() => { if (always) rememberSite(url); setTimeout(onClose, 0); }}
            >
              {tx('openSite')}
            </a>
          ))}
        </div>
        {!(danger && check.reason === 'reported') && (
          <button type="button" className="mx-auto mt-2 flex min-h-[44px] items-center px-4 text-[13px] font-semibold text-zinc-400 [@media(hover:hover)]:hover:text-white" onClick={() => { onClose(); openSafetyReport({ target: url.href, name: site }); }}>
            {tx('report')}
          </button>
        )}
      </div>
    </FilesSheet>
  );
}
