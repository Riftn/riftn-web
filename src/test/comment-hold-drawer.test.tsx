import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { ChatHoldSheet } from '@/components/app/chat/ChatHoldSheet';

vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string, fallback?: string) => fallback ?? key }) }));
vi.mock('@/components/app/emoji/EmojiPanel', () => ({ EmojiPanel: () => null }));
vi.mock('@/components/app/emoji/EmojiText', () => ({ InlineEmoji: () => null }));
vi.mock('@/components/app/chat/ChatReactorsList', () => ({ reactorCount: () => 0, reactionEntries: () => [] }));
vi.mock('@/components/app/chat/ChatReactorsDrawer', () => ({ ChatReactorsDrawer: () => null }));
vi.mock('@/components/app/chat/ReactorFaces', () => ({ ReactorFaces: () => null }));

afterEach(cleanup);

function openSheet(showAllActions: boolean) {
  const onOpenChange = vi.fn();
  const copy = vi.fn();
  const reply = vi.fn();
  render(
    <ChatHoldSheet open onOpenChange={onOpenChange} showAllActions={showAllActions}
      preview={{ sender: 'Sam', text: 'Hello' }} quickReactions={['🔥']} onReact={vi.fn()} allowMore={false}
      actions={[
        { key: 'reply', label: 'Reply', prime: true, icon: null, onSelect: reply },
        { key: 'copy', label: 'Copy', icon: null, onSelect: copy },
        { key: 'report', label: 'Report', icon: null, onSelect: vi.fn() },
      ]}
    />,
  );
  return { onOpenChange, copy, reply };
}

it('opens comment actions alongside the preview and reactions without another tap', () => {
  const { onOpenChange, copy, reply } = openSheet(true);
  expect(screen.getByText('Hello')).toBeInTheDocument();
  expect(screen.getByRole('button', { name: '🔥' })).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'More' })).toBeNull();
  expect(screen.getAllByRole('menuitem').map(item => item.textContent)).toEqual(['Reply', 'Copy', 'Report']);
  fireEvent.click(screen.getByRole('menuitem', { name: 'Copy' }));
  expect(copy).toHaveBeenCalledOnce();
  expect(reply).not.toHaveBeenCalled();
  expect(onOpenChange).toHaveBeenCalledWith(false);
});

it('keeps chat actions compact until More is pressed', () => {
  openSheet(false);
  expect(screen.queryByRole('menuitem', { name: 'Copy' })).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'More' }));
  expect(screen.getByRole('menuitem', { name: 'Copy' })).toBeInTheDocument();
});
