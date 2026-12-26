/** The last question before somebody else's file is saved, or why it can't be. */
import { useEffect, useRef, useState } from 'react';
import { FileBadge, FilesSheet } from '@/components/app/files/MyFilesParts';
import { checkFile, type FileCheck } from '@/lib/api/dehub/safety';
import { isPlainFile, openSafetyReport, type FileToSave } from '@/lib/file-safety';
import { useSafetyCopy, type SafetyCopyKey } from '@/lib/safety-copy';
import { KIT_BOX, SafetyLine } from './SafetyLine';

const ASK_AGAIN_MS = 3_000;
const TRIES = 6;

const BLOCKED: Record<string, SafetyCopyKey> = { virus: 'blockedVirus', program: 'blockedProgram', reported: 'blockedReported' };
const CARE: Record<string, SafetyCopyKey> = { archive_program: 'careProgram', locked_archive: 'careLocked', suspicious: 'careSuspicious', careful: 'careGeneral' };

export default function FileSheet({ file, onClose }: { file: FileToSave; onClose: () => void }) {
  const tx = useSafetyCopy();
  const [check, setCheck] = useState<FileCheck | null | undefined>(file.check === undefined && file.url ? undefined : file.check ?? null);
  // Without an address there is nothing to ask again about; the row it came from keeps up by itself.
  const [gaveUp, setGaveUp] = useState(!file.url);
  // A picture or a PDF that turns out fine saves by itself; the tap already asked for it.
  const close = useRef(onClose);
  close.current = onClose;

  useEffect(() => {
    if (!file.url) return;
    const { url, name, save } = file;
    let live = true;
    let timer: ReturnType<typeof setTimeout>;
    const ask = async (tries: number) => {
      const found = await checkFile(url, name);
      if (!live) return;
      setCheck(found);
      if (found?.state === 'clean' && !found.reason && isPlainFile(name)) { close.current(); save(); return; }
      if (found?.state !== 'checking') return;
      if (tries >= TRIES) setGaveUp(true);
      else timer = setTimeout(() => void ask(tries + 1), ASK_AGAIN_MS);
    };
    void ask(1);
    return () => { live = false; clearTimeout(timer); };
  }, [file]);

  const blocked = check?.state === 'blocked';
  const waiting = check === undefined || (check?.state === 'checking' && !gaveUp);
  const canSave = !blocked && !waiting && check?.state !== 'checking';
  const care = check?.reason ? CARE[check.reason] : undefined;
  const target = file.reportTarget;

  return (
    <FilesSheet
      open
      front
      onOpenChange={(open) => { if (!open) onClose(); }}
      title={blocked ? tx('fileBlocked') : tx('fileTitle')}
      subtitle={blocked ? undefined : tx('fileBody')}
    >
      <div data-file-sheet={check === undefined ? 'checking' : check?.state ?? 'unknown'}>
        <div className="flex items-center gap-3 rounded-xl p-3" style={KIT_BOX}>
          <FileBadge file={{ name: file.name, kind: 'other' }} />
          <span className="min-w-0 flex-1 text-[14px] font-semibold leading-snug text-white line-clamp-3 [overflow-wrap:anywhere]" dir="auto">{file.name}</span>
        </div>

        {blocked ? <SafetyLine tone="stop">{tx(BLOCKED[check.reason ?? ''] ?? 'blockedReported')}</SafetyLine>
          : file.sealed ? <SafetyLine tone="care">{tx('fileSealed')}</SafetyLine>
          : waiting ? <SafetyLine tone="wait">{tx('fileChecking')}</SafetyLine>
          : check?.state === 'checking' ? <SafetyLine tone="plain">{tx('fileStillChecking')}</SafetyLine>
          : check?.state === 'clean' ? <SafetyLine tone="ok">{tx('fileClean')}</SafetyLine>
          : <SafetyLine tone="care">{tx(check?.reason === 'too_big' ? 'fileTooBig' : 'fileUnknown')}</SafetyLine>}
        {care && <SafetyLine tone="care">{tx(care)}</SafetyLine>}
        {!care && file.sealed && !isPlainFile(file.name) && <SafetyLine tone="care">{tx('careGeneral')}</SafetyLine>}

        <div className="mt-5 flex gap-2">
          <button type="button" data-kit-button={blocked ? 'primary' : 'quiet'} className="flex-1" onClick={onClose}>{tx('goBack')}</button>
          {!blocked && (
            <button type="button" data-kit-button="primary" className="flex-1" disabled={!canSave} onClick={() => { onClose(); file.save(); }}>{tx('saveFile')}</button>
          )}
        </div>
        {target && check?.reason !== 'reported' && (
          <button type="button" className="mx-auto mt-2 flex min-h-[44px] items-center px-4 text-[13px] font-semibold text-zinc-400 [@media(hover:hover)]:hover:text-white" onClick={() => { onClose(); openSafetyReport({ target, postId: file.postId, name: file.name }); }}>
            {tx('report')}
          </button>
        )}
      </div>
    </FilesSheet>
  );
}
