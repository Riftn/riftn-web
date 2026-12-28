/**
 * Select in Public Chat: tick several lines, then copy, forward or delete them
 * together. Same bar, ticks and dialogs as private chats.
 */
import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { cn } from '@/lib/utils';
import { forwardPublicChatLine } from '@/lib/api/dehub';
import { hideLineForMe } from '@/lib/public-chat-hidden';
import type { Message } from './ChatMessage';
import { DeleteMessageDialog, type DeleteScope } from './DeleteMessageDialog';
import { ForwardMessageDialog } from './ForwardMessageDialog';
import { MessagePickTick, MessageSelectBar } from './MessageSelectBar';

/** Lines the server has saved, so they can be forwarded and deleted. */
export const canPickLine = (message: Message) => /^[0-9a-f]{24}$/i.test(message.id);

/** One line while picking: the whole row is the tap target. Otherwise it adds nothing to the page. */
export function PublicPickRow({ message, picked, onToggle, children }: {
  message: Message;
  picked: Set<string> | null;
  onToggle: (id: string) => void;
  children: ReactNode;
}) {
  const on = !!picked && canPickLine(message);
  const checked = on && picked.has(message.id);
  const toggle = () => onToggle(message.id);
  // The same two boxes either way, so a line keeps its state (a translation,
  // a playing voice note) when picking starts and ends.
  return (
    <div
      data-msg-picked={on ? String(checked) : undefined}
      {...(on ? {
        role: 'checkbox',
        'aria-checked': checked,
        'aria-label': `${message.userName}: ${message.content}`,
        tabIndex: 0,
        onClick: toggle,
        onKeyDown: (event: React.KeyboardEvent) => {
          if (event.key !== 'Enter' && event.key !== ' ') return;
          event.preventDefault();
          toggle();
        },
      } : {})}
      className={on
        ? cn('flex cursor-pointer select-none items-center pl-3 transition-colors', checked
          ? 'bg-[color-mix(in_srgb,currentColor_8%,transparent)]'
          : 'hover:bg-[color-mix(in_srgb,currentColor_4%,transparent)]')
        : 'contents'}
    >
      {on && <MessagePickTick checked={checked} />}
      <div className={on ? 'pointer-events-none min-w-0 flex-1' : 'contents'}>{children}</div>
    </div>
  );
}

export function usePublicChatPicking({ lines, roomId, account, canDeleteAny, deleteForEveryone }: {
  /** The lines on screen, oldest first. */
  lines: Message[];
  roomId: string | null;
  account: string | null | undefined;
  /** Moderators may take any line down for everyone. */
  canDeleteAny: boolean;
  deleteForEveryone: (messageId: string) => void | Promise<void>;
}) {
  const { t } = useTranslation();
  const [picked, setPicked] = useState<Set<string> | null>(null);
  const [forwarding, setForwarding] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const on = picked !== null;

  const list = useMemo(
    () => (picked ? lines.filter((m) => picked.has(m.id) && canPickLine(m)) : []),
    [picked, lines],
  );
  const startPick = useCallback((message: Message) => setPicked(new Set([message.id])), []);
  const togglePick = useCallback((id: string) => {
    setPicked((prev) => {
      const next = new Set(prev ?? []);
      if (!next.delete(id)) next.add(id);
      return next;
    });
  }, []);
  const stopPicking = useCallback(() => setPicked(null), []);

  useEffect(() => { setPicked(null); }, [roomId, account]);
  useEffect(() => {
    if (!on) return;
    const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape' && !event.defaultPrevented) setPicked(null); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [on]);

  const copy = async () => {
    const text = list.map((m) => m.content.trim()).filter(Boolean).join('\n');
    if (!text) { toast.error(t('msgSelect.nothingToCopy', { defaultValue: 'Nothing to copy in the picked messages' })); return; }
    try {
      await navigator.clipboard.writeText(text);
      toast.success(t('msgSelect.copied', { defaultValue: 'Copied {{count}} messages', count: list.length }));
      setPicked(null);
    } catch {
      toast.error(t('msgSelect.copyFailed', { defaultValue: 'Could not copy' }));
    }
  };

  const forwardTo = async (conversationId: string) => {
    let ok = 0;
    // One after another, so they arrive in the order they were said.
    for (const line of list) {
      try { await forwardPublicChatLine(line.id, conversationId); ok += 1; } catch { /* counted below */ }
    }
    if (ok === list.length) {
      toast.success(t('msgSelect.forwarded', { defaultValue: '{{count}} messages forwarded', count: ok }));
      setPicked(null);
    } else if (ok) toast.error(t('msgSelect.partForwarded', { defaultValue: 'Forwarded {{ok}} of {{total}}', ok, total: list.length }));
    else toast.error(t('copy.60761edbfeb6', { defaultValue: 'Could not forward the message.' }));
  };

  const mine = account?.toLowerCase();
  const forEveryone = list.length > 0 && (canDeleteAny || list.every((m) => !!mine && m.userId.toLowerCase() === mine));
  const remove = (scope: DeleteScope) => {
    for (const line of list) {
      if (scope === 'everyone' && forEveryone) void deleteForEveryone(line.id);
      else hideLineForMe(account, line.id);
    }
    setPicked(null);
  };

  const touch = typeof window !== 'undefined' && !!window.matchMedia?.('(pointer: coarse)').matches;
  return {
    picked,
    startPick,
    togglePick,
    stopPicking,
    bar: on ? (
      <MessageSelectBar
        count={list.length}
        ownCount={list.length}
        touch={touch}
        onCopy={() => { void copy(); }}
        onForward={() => setForwarding(true)}
        onDelete={() => setDeleting(true)}
        onCancel={stopPicking}
      />
    ) : null,
    dialogs: (
      <>
        <ForwardMessageDialog open={forwarding} onOpenChange={setForwarding} onSelect={(id) => { void forwardTo(id); }} />
        <DeleteMessageDialog
          open={deleting}
          onOpenChange={setDeleting}
          count={list.length}
          canDeleteForEveryone={forEveryone}
          onDelete={remove}
        />
      </>
    ),
  };
}
