/**
 * The start form in a dialog, for Public Chat's "Move to debate": it opens with
 * the chat line as the topic and its own heading. The Debates page has the same
 * form (DebateForm) on the page itself. Rules live in
 * supabase/migrations/20261130200000_debates_board.sql.
 */
import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { DebateForm, useDebateDraft } from '@/components/app/debates/DebateForm';
import type { Me } from '@/lib/debates';

/** A chat line as a debate topic: one line, at most 140 characters. */
export function debateTopicFrom(text: string): string {
  const flat = text.replace(/\s+/g, ' ').trim();
  return flat.length > 140 ? `${flat.slice(0, 139).trimEnd()}…` : flat;
}

export function CreateDebateDialog({ open, onOpenChange, me, onCreated, initialTitle, heading, body, submitLabel }: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  me: Me | null;
  onCreated: (id: string, title: string) => void | Promise<void>;
  /** Filled into the topic each time the dialog opens. */
  initialTitle?: string;
  heading?: string;
  body?: string;
  submitLabel?: string;
}) {
  const { t } = useTranslation();
  const { draft, change } = useDebateDraft();

  useEffect(() => {
    if (open && initialTitle !== undefined) change({ title: initialTitle });
  }, [open, initialTitle, change]);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>{heading ?? t('debates.startTitle', { defaultValue: 'Start a debate' })}</DialogTitle>
          <DialogDescription className={body ? undefined : 'sr-only'}>{body ?? t('debates.startBody', { defaultValue: 'Pick a topic and its two sides. People put their face on a side and challenge each other.' })}</DialogDescription>
        </DialogHeader>
        <DebateForm draft={draft} change={change} me={me} onCreated={onCreated} submitLabel={submitLabel} />
      </DialogContent>
    </Dialog>
  );
}
