import { fireEvent, render, screen } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { DeleteMessageDialog } from '../DeleteMessageDialog';
import { setChatDeleteChoice } from '@/lib/chat-delete-choice';

vi.mock('@/lib/chat-delete-choice', () => ({
  useChatDeleteChoice: () => 'ask',
  setChatDeleteChoice: vi.fn(),
}));
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string) => key }) }));
vi.mock('@/components/ui/button', () => ({ buttonVariants: () => '' }));
vi.mock('@/lib/overlay-open', async () => ({ OverlayOpenTracker: (await import('react')).forwardRef(() => null) }));

function show(subject: 'chat' | 'message') {
  const onOpenChange = vi.fn();
  const onDelete = vi.fn();
  const onParentClick = vi.fn();
  render(
    <div onClick={onParentClick}>
      <DeleteMessageDialog open subject={subject} canDeleteForEveryone
        onOpenChange={onOpenChange} onDelete={onDelete} />
    </div>,
  );
  return { onOpenChange, onDelete, onParentClick };
}

it.each(['chat', 'message'] as const)('cancels %s deletion on a backdrop tap', (subject) => {
  const { onOpenChange, onDelete, onParentClick } = show(subject);
  if (subject === 'message') fireEvent.click(document.querySelector('[data-msg-delete-remember]')!);
  fireEvent.click(screen.getByRole('alertdialog'));
  expect(onOpenChange).not.toHaveBeenCalled();
  onParentClick.mockClear();
  const backdrop = document.querySelector('[data-radix-dialog-overlay]')!;
  fireEvent.pointerDown(backdrop, { pointerType: 'touch' });
  fireEvent.pointerUp(backdrop, { pointerType: 'touch' });
  fireEvent.click(backdrop);
  expect(onOpenChange).toHaveBeenCalledExactlyOnceWith(false);
  expect(onParentClick).not.toHaveBeenCalled();
  expect(onDelete).not.toHaveBeenCalled();
  expect(setChatDeleteChoice).not.toHaveBeenCalled();
});

it.each(['me', 'everyone'])('deletes only for the selected scope %s', (scope) => {
  const { onDelete } = show('chat');
  fireEvent.click(document.querySelector(`[data-msg-delete-${scope}]`)!);
  expect(onDelete).toHaveBeenCalledExactlyOnceWith(scope);
});

it.each(['me', 'everyone'])('ignores a queued %s press after dismissing chat deletion', (scope) => {
  const { onOpenChange, onDelete } = show('chat');
  fireEvent.click(document.querySelector('[data-radix-dialog-overlay]')!);
  // The dialog can still be mounted while the parent processes the close.
  fireEvent.click(document.querySelector(`[data-msg-delete-${scope}]`)!);
  expect(onDelete).not.toHaveBeenCalled();
  expect(onOpenChange).toHaveBeenCalledExactlyOnceWith(false);
});

it('accepts a new explicit choice after reopening a dismissed chat dialog', () => {
  const onDelete = vi.fn();
  const dialog = (open: boolean) => (
    <DeleteMessageDialog open={open} subject="chat" canDeleteForEveryone
      onOpenChange={vi.fn()} onDelete={onDelete} />
  );
  const view = render(dialog(true));
  fireEvent.click(document.querySelector('[data-radix-dialog-overlay]')!);
  view.rerender(dialog(false));
  view.rerender(dialog(true));
  fireEvent.click(document.querySelector('[data-msg-delete-me]')!);
  expect(onDelete).toHaveBeenCalledExactlyOnceWith('me');
});
