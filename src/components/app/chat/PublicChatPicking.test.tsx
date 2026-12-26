import { act, fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, expect, it, vi } from 'vitest';
import type { Message } from './ChatMessage';

const mocks = vi.hoisted(() => ({
  forward: vi.fn(async (_line: string, _to: string) => {}),
  hide: vi.fn(),
  bar: {} as Record<string, () => void>,
  send: null as null | ((id: string) => void),
  del: null as null | { canDeleteForEveryone: boolean; onDelete: (scope: 'me' | 'everyone') => void },
}));
vi.mock('@/lib/api/dehub', () => ({ forwardPublicChatLine: mocks.forward }));
vi.mock('@/lib/public-chat-hidden', () => ({ hideLineForMe: mocks.hide }));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
vi.mock('./ForwardMessageDialog', () => ({ ForwardMessageDialog: (p: { onSelect: (id: string) => void }) => { mocks.send = p.onSelect; return null; } }));
vi.mock('./DeleteMessageDialog', () => ({ DeleteMessageDialog: (p: NonNullable<typeof mocks.del>) => { mocks.del = p; return null; } }));
vi.mock('./MessageSelectBar', () => ({
  MessagePickTick: () => null,
  MessageSelectBar: (p: Record<string, () => void> & { count: number }) => { mocks.bar = p; return <output>{p.count}</output>; },
}));
import { PublicPickRow, usePublicChatPicking } from './PublicChatPicking';

const line = (n: number, userId: string) => ({ id: String(n).repeat(24), userId, userName: `u${n}`, content: `line ${n}` }) as unknown as Message;
const lines = [line(1, '0xME'), line(2, '0xother'), line(3, '0xme'), { ...line(4, '0xme'), id: 'temp-4' }];
const everyone = vi.fn();

function Chat({ moderator = false }: { moderator?: boolean }) {
  const picking = usePublicChatPicking({ lines, roomId: 'global', account: '0xMe', canDeleteAny: moderator, deleteForEveryone: everyone });
  return (
    <>
      <button onClick={() => picking.startPick(lines[2])}>start</button>
      {lines.map((m) => <PublicPickRow key={m.id} message={m} picked={picking.picked} onToggle={picking.togglePick}>{m.content}</PublicPickRow>)}
      {picking.bar}
      {picking.dialogs}
    </>
  );
}
const begin = (moderator = false) => { render(<Chat moderator={moderator} />); fireEvent.click(screen.getByText('start')); };

beforeEach(() => vi.clearAllMocks());

it('offers only saved lines, and forwards the picked ones in the order they were said', async () => {
  begin();
  expect(screen.getAllByRole('checkbox')).toHaveLength(3);
  fireEvent.click(screen.getByText('line 1'));
  expect(screen.getByRole('status').textContent).toBe('2');
  await act(async () => mocks.send!('dm'));
  expect(mocks.forward.mock.calls).toEqual([[lines[0].id, 'dm'], [lines[2].id, 'dm']]);
  expect(screen.queryAllByRole('checkbox')).toHaveLength(0);
});

it('deletes for everyone only when every picked line is yours', () => {
  begin();
  fireEvent.click(screen.getByText('line 2'));
  expect(mocks.del!.canDeleteForEveryone).toBe(false);
  act(() => mocks.del!.onDelete('everyone'));
  expect(everyone).not.toHaveBeenCalled();
  expect(mocks.hide.mock.calls.map((c) => c[1])).toEqual([lines[1].id, lines[2].id]);
});

it('lets a moderator take any picked line down', () => {
  begin(true);
  fireEvent.click(screen.getByText('line 2'));
  act(() => mocks.del!.onDelete('everyone'));
  expect(everyone.mock.calls).toEqual([[lines[1].id], [lines[2].id]]);
});

it('leaves picking on Escape', () => {
  begin();
  fireEvent.keyDown(window, { key: 'Escape' });
  expect(screen.queryAllByRole('checkbox')).toHaveLength(0);
});
