/** Says what is wrong with a link or a file. The server hides it once a few people agree. */
import { useState } from 'react';
import { toast } from 'sonner';
import { FilesSheet } from '@/components/app/files/MyFilesParts';
import { useAuth } from '@/contexts/AuthContext';
import { sendSafetyReport, type SafetyReason } from '@/lib/api/dehub/safety';
import type { SafetyReportTarget } from '@/lib/file-safety';
import { useSafetyCopy, type SafetyCopyKey } from '@/lib/safety-copy';
import { KIT_BOX } from './SafetyLine';

const REASONS: [SafetyReason, SafetyCopyKey][] = [
  ['malware', 'reasonMalware'], ['scam', 'reasonScam'], ['child_abuse', 'reasonChild'], ['illegal', 'reasonIllegal'],
  ['sexual_content', 'reasonSexual'], ['copyright', 'reasonCopyright'], ['spam', 'reasonSpam'], ['other', 'reasonOther'],
];

type Sent = { hidden?: boolean; already?: boolean } | null | undefined;

export default function SafetyReportSheet({ report, onClose, send }: {
  report: SafetyReportTarget;
  onClose: () => void;
  /** A share link can be reported signed out, through its own door. */
  send?: (reason: SafetyReason, info: string) => Promise<Sent>;
}) {
  const tx = useSafetyCopy();
  const { isAuthenticated, openLoginModal } = useAuth();
  const [reason, setReason] = useState<SafetyReason>('malware');
  const [info, setInfo] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    if (busy) return;
    if (!send && !isAuthenticated) { onClose(); openLoginModal(); return; }
    setBusy(true);
    try {
      const sent: Sent = send ? await send(reason, info) : (await sendSafetyReport({ target: report.target, postId: report.postId, reason, info })).result;
      toast.success(tx(sent?.already ? 'reportAlready' : sent?.hidden ? 'reportHidden' : 'reportSent'));
      onClose();
    } catch {
      toast.error(tx('reportFailed'));
      setBusy(false);
    }
  };

  return (
    <FilesSheet open front onOpenChange={(open) => { if (!open) onClose(); }} title={tx('reportTitle', { name: report.name })} subtitle={tx('reportBody')}>
      <div data-safety-report>
        <div className="flex flex-wrap gap-2" role="radiogroup">
          {REASONS.map(([id, key]) => (
            <button
              key={id}
              type="button"
              role="radio"
              aria-checked={reason === id}
              onClick={() => setReason(id)}
              data-selected={reason === id ? 'true' : undefined}
              data-keep-white={reason === id ? '' : undefined}
              className={reason === id ? 'h-10 rounded-[10px] bg-white px-3 text-[13px] font-semibold text-black' : 'h-10 rounded-[10px] px-3 text-[13px] font-semibold text-white'}
              style={reason === id ? undefined : KIT_BOX}
            >
              {tx(key)}
            </button>
          ))}
        </div>
        <textarea value={info} onChange={(e) => setInfo(e.target.value)} maxLength={500} placeholder={tx('tellUsMore')} aria-label={tx('tellUsMore')} className="mt-3 h-24 w-full resize-none rounded-[10px] p-3 text-[16px] text-white outline-none placeholder:text-zinc-500" style={KIT_BOX} />
        <button type="button" data-kit-button="primary" className="mt-4 w-full" disabled={busy} aria-busy={busy} onClick={() => void submit()}>{tx('reportSend')}</button>
      </div>
    </FilesSheet>
  );
}
