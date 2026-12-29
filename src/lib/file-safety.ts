/** Asking before a file somebody else posted lands on this device. */
import type { FileCheck } from '@/lib/api/dehub/safety';

export interface FileToSave {
  name: string;
  /** Its Riftn address, when the check still has to be asked for. */
  url?: string;
  /** What the server already said about it. */
  check?: FileCheck | null;
  /** End-to-end encrypted: nobody but the two of them can look inside. */
  sealed?: boolean;
  /** What a report is about: `post:<id>`, `share:<slug>` or an address. */
  reportTarget?: string;
  postId?: string;
  save: () => void;
}

/** Shows as itself and can't run anything. */
const PLAIN = /\.(?:jpe?g|png|gif|webp|avif|heic|bmp|mp4|m4v|mov|webm|mkv|mp3|m4a|aac|wav|flac|ogg|opus|txt|md|csv|srt|vtt|pdf|epub)$/i;
export const isPlainFile = (name: string) => PLAIN.test(name.trim());

export const FILE_SAFETY_EVENT = 'riftn:save-file';

/** Saves a file that is known to be fine, and asks about any other. */
export function saveWithCare(file: FileToSave): void {
  if (file.check?.state === 'clean' && !file.check.reason && isPlainFile(file.name)) { file.save(); return; }
  // Nobody took the event (the sheet hasn't loaded): the server still refuses a bad file.
  const event = new CustomEvent<FileToSave>(FILE_SAFETY_EVENT, { detail: file, cancelable: true });
  if (window.dispatchEvent(event)) file.save();
}

export const SAFETY_REPORT_EVENT = 'riftn:safety-report';
export interface SafetyReportTarget { target: string; postId?: string; name: string }
export const openSafetyReport = (detail: SafetyReportTarget) => { window.dispatchEvent(new CustomEvent(SAFETY_REPORT_EVENT, { detail })); };
