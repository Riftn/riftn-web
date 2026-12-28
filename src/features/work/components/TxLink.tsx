import ExternalLink from "@/components/ui/cut-icons/open-externally";

import { workExplorerTxUrl } from '@/lib/contracts/dehub-work';
import type { StatusTone } from '@/components/app/StatusWord';
import type { WorkJobStatus } from '../types';

/**
 * A settled on-chain transaction for a bounty — escrow funding, a payout, or a
 * dispute resolution. Shared by the bounty detail page and the history list so
 * the two can't drift on either the explorer host or the truncation shape.
 */
export function TxLink({ label, txHash, chain=8453 }: { label: string; txHash: string; chain?: number }) {
  return (
    <a
      href={workExplorerTxUrl(txHash,chain)}
      target="_blank"
      rel="noreferrer"
      className="inline-flex items-center gap-1 text-[11px] text-white/50 hover:text-white"
    >
      <ExternalLink className="w-3 h-3" /> {label}: {txHash.slice(0, 6)}…{txHash.slice(-4)}
    </a>
  );
}

/** Only a job in dispute is marked. */
export function statusTone(status: WorkJobStatus): StatusTone {
  return status === 'disputed' ? 'bad' : 'plain';
}

/**
 * `in_progress` reads as a slug everywhere it is printed; the UI wants a phrase,
 * and a translated one. Callers pass the returned key through `t()`, so every
 * surface that prints a status — board, history, detail, link embed — spells it
 * the same way in every language.
 */
export function statusLabelKey(status: string): string {
  const keys: Record<string, string> = {
    draft: 'work.statusDraft',
    open: 'work.statusOpen',
    in_progress: 'work.statusInProgress',
    completed: 'work.statusCompleted',
    disputed: 'work.statusDisputed',
    cancelled: 'work.statusCancelled',
    expired: 'work.statusExpired',
    pending: 'work.statusPending',
    approved: 'work.statusApproved',
    rejected: 'work.statusRejected',
    awarded: 'work.statusAwarded',
    paid: 'work.statusPaid',
  };
  return keys[status] ?? status.replace(/_/g, ' ');
}
