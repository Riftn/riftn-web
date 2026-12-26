/**
 * Catches taps on links that leave Riftn, before the page's own handlers, and
 * loads the sheets that ask. Links already known to be fine are left alone.
 */
import { lazy, Suspense, useCallback, useEffect, useState } from 'react';
import { checkLink } from '@/lib/api/dehub/safety';
import { reportPostEvent } from '@/lib/api/dehub/post-stats';
import { isRememberedSite, opensStraightAway, outsideUrl, setLinkAsker } from '@/lib/outside-links';
import { FILE_SAFETY_EVENT, SAFETY_REPORT_EVENT, type FileToSave, type SafetyReportTarget } from '@/lib/file-safety';

const LeaveSheet = lazy(() => import('./LeaveSheet'));
const FileSheet = lazy(() => import('./FileSheet'));
const SafetyReportSheet = lazy(() => import('./SafetyReportSheet'));

/** Written by Riftn, not by members. */
const OUR_WORDS = /^\/(?:blog|docs|guide|compare|careers|download|apk)(?:\/|$)/;
const QUICK_CHECK_MS = 1_500;
/** Code dressed up as a link. Nothing on Riftn uses one, so a tap on it does nothing. */
const CODE_LINK = /^(?:javascript|vbscript):$/;

export default function SafetyGate() {
  const [link, setLink] = useState<URL | null>(null);
  const [file, setFile] = useState<FileToSave | null>(null);
  const [report, setReport] = useState<SafetyReportTarget | null>(null);

  const ask = useCallback((url: URL) => {
    if (!isRememberedSite(url)) { setLink(url); return; }
    // The tab opens inside the tap, or the browser blocks it, and waits for a last look at the lists.
    const tab = window.open('', '_blank');
    if (!tab) { setLink(url); return; }
    tab.opener = null;
    const late = new Promise<null>((done) => { setTimeout(() => done(null), QUICK_CHECK_MS); });
    void Promise.race([checkLink(url.href), late]).then((found) => {
      if (found && found.state !== 'ok') { tab.close(); setLink(url); return; }
      tab.location.replace(url.href);
    });
  }, []);

  useEffect(() => {
    setLinkAsker(ask);
    const onTap = (e: MouseEvent) => {
      if (e.defaultPrevented || e.button > 1 || !(e.target instanceof Element)) return;
      const a = e.target.closest('a[href]');
      if (!(a instanceof HTMLAnchorElement)) return;
      if (CODE_LINK.test(a.protocol)) { e.preventDefault(); e.stopPropagation(); return; }
      if (a.closest('[data-safe-link]') || a.isContentEditable) return;
      // A button drawn on top of a link card is its own thing.
      const button = e.target.closest('button, [role="button"]');
      if (button && a.contains(button)) return;
      const url = outsideUrl(a.href);
      if (!url || opensStraightAway(url) || OUR_WORDS.test(window.location.pathname)) return;
      e.preventDefault();
      e.stopPropagation();
      reportPostEvent(a.closest('[data-stats-token]')?.getAttribute('data-stats-token'), 'link');
      ask(url);
    };
    document.addEventListener('click', onTap, true);
    document.addEventListener('auxclick', onTap, true);
    return () => {
      setLinkAsker(null);
      document.removeEventListener('click', onTap, true);
      document.removeEventListener('auxclick', onTap, true);
    };
  }, [ask]);

  useEffect(() => {
    const onFile = (e: Event) => { e.preventDefault(); setFile((e as CustomEvent<FileToSave>).detail); };
    const onReport = (e: Event) => setReport((e as CustomEvent<SafetyReportTarget>).detail);
    window.addEventListener(FILE_SAFETY_EVENT, onFile);
    window.addEventListener(SAFETY_REPORT_EVENT, onReport);
    return () => {
      window.removeEventListener(FILE_SAFETY_EVENT, onFile);
      window.removeEventListener(SAFETY_REPORT_EVENT, onReport);
    };
  }, []);

  return (
    <Suspense fallback={null}>
      {link && <LeaveSheet key={link.href} url={link} onClose={() => setLink(null)} />}
      {file && <FileSheet file={file} onClose={() => setFile(null)} />}
      {report && <SafetyReportSheet report={report} onClose={() => setReport(null)} />}
    </Suspense>
  );
}
