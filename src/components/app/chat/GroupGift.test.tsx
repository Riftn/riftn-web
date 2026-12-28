import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, expect, it, vi } from 'vitest';
import { GroupGiftCard } from './GroupGiftCard';
import GroupGiftSheet from './GroupGiftSheet';
import { cancelGroupGift, claimGroupGift, readGroupGift, sendGroupGift } from '@/lib/api/dehub/group-gifts';
import { groupGiftId, groupGiftLine, lineWords } from '@/lib/group-gift';

const ID = '0b8c1f0e-2f64-4f0e-9c56-3a1a8a3f2b11';
let balance = '5000';
vi.mock('@/lib/api/dehub/group-gifts', () => ({ sendGroupGift: vi.fn(), claimGroupGift: vi.fn(), cancelGroupGift: vi.fn(async () => ({})), readGroupGift: vi.fn() }));
vi.mock('@/hooks/use-app-tokens', () => ({ APP_TOKENS_QUERY_KEY: 'app-tokens-me', useAppTokens: () => ({ data: { balance } }) }));
vi.mock('@/components/ui/drawer', () => ({ Drawer: (p: any) => p.children, DrawerContent: (p: any) => <div>{p.children}</div>, DrawerHeader: (p: any) => <div>{p.children}</div>, DrawerTitle: (p: any) => <h2>{p.children}</h2> }));
vi.mock('sonner', () => ({ toast: { error: vi.fn() } }));

const gift = (extra = {}) => ({ id: ID, communityId: 'room', tier: 'rose', sender: { address: '0xsender' }, amount: '100', share: '20', people: 5, taken: 2, faces: [], mine: false, open: true, endsAt: '', ...extra });
const show = (node: React.ReactElement) => render(<MemoryRouter><QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>{node}</QueryClientProvider></MemoryRouter>);
const card = (wallet: string | null = '0xme', canTake = true) => <GroupGiftCard id={ID} communityId="room" walletAddress={wallet} canTake={canTake} />;
const TAKE = /Get your share|groupGift\.take/;

beforeEach(() => { vi.clearAllMocks(); balance = '5000'; });

it('hides the id of a gift in its line and reads it back', () => {
  const content = groupGiftLine('Gift: 100 Tokens for 5 people', ID);
  expect(lineWords(content)).toBe('Gift: 100 Tokens for 5 people');
  expect(groupGiftId({ message_type: 'gift', content })).toBe(ID);
  // Typed by hand in a normal message, the same text is only text.
  expect(groupGiftId({ message_type: 'text', content })).toBeNull();
});

it('takes a share once, then says what you got', async () => {
  vi.mocked(readGroupGift).mockResolvedValue(gift() as any);
  vi.mocked(claimGroupGift).mockResolvedValue({ gift: gift({ mine: true, taken: 3 }), balance: '20' } as any);
  show(card());
  fireEvent.click(await screen.findByRole('button', { name: TAKE }));
  await waitFor(() => expect(document.querySelector('[data-group-gift-state]')).toBeTruthy());
  expect(claimGroupGift).toHaveBeenCalledWith('0xme', ID);
  expect(screen.queryByRole('button', { name: TAKE })).toBeNull();
});

it.each([['the sender', card('0xSENDER')], ['someone outside the group', card(null, false)]])('has nothing to take for %s', async (_who, node) => {
  vi.mocked(readGroupGift).mockResolvedValue(gift() as any);
  show(node);
  await waitFor(() => expect(document.querySelector('[data-group-gift]')).toBeTruthy());
  expect(screen.queryByRole('button', { name: TAKE })).toBeNull();
});

it('draws nothing for a gift that belongs to another group', async () => {
  vi.mocked(readGroupGift).mockResolvedValue(gift({ communityId: 'other' }) as any);
  show(card());
  await waitFor(() => expect(document.querySelector('.animate-pulse')).toBeNull());
  expect(document.querySelector('[data-group-gift]')).toBeNull();
});

const SEND = /Send gift|groupGift\.send/;
it('sends the picked gift and posts its line', async () => {
  vi.mocked(sendGroupGift).mockResolvedValue({ gift: gift(), balance: '4900' } as any);
  const post = vi.fn(async () => {}); const onClose = vi.fn();
  show(<GroupGiftSheet communityId="room" walletAddress="0xme" post={post} onClose={onClose} />);
  fireEvent.click(screen.getByRole('button', { name: SEND }));
  await waitFor(() => expect(onClose).toHaveBeenCalled());
  expect(sendGroupGift).toHaveBeenCalledWith('0xme', expect.objectContaining({ communityId: 'room', tier: 'rose', amount: '100', people: 5 }));
  expect(post).toHaveBeenCalledWith(expect.stringContaining(`[gift:${ID}]`));
  expect(cancelGroupGift).not.toHaveBeenCalled();
});

it('takes the gift back when the chat refuses the line', async () => {
  vi.mocked(sendGroupGift).mockResolvedValue({ gift: gift(), balance: '4900' } as any);
  show(<GroupGiftSheet communityId="room" walletAddress="0xme" post={async () => { throw new Error('muted'); }} onClose={() => {}} />);
  fireEvent.click(screen.getByRole('button', { name: SEND }));
  await waitFor(() => expect(cancelGroupGift).toHaveBeenCalledWith(ID));
});

it('keeps one key while the answer is unknown, so a retry never pays twice', async () => {
  vi.mocked(sendGroupGift).mockRejectedValue(new Error('network'));
  show(<GroupGiftSheet communityId="room" walletAddress="0xme" post={async () => {}} onClose={() => {}} />);
  for (const times of [1, 2]) {
    await waitFor(() => expect(screen.getByRole('button', { name: SEND })).toBeEnabled());
    fireEvent.click(screen.getByRole('button', { name: SEND }));
    await waitFor(() => expect(sendGroupGift).toHaveBeenCalledTimes(times));
  }
  const [a, b] = vi.mocked(sendGroupGift).mock.calls.map(call => call[1].key);
  expect(a).toBe(b);
});

it('offers tokens instead of sending when the balance is short', () => {
  balance = '10';
  show(<GroupGiftSheet communityId="room" walletAddress="0xme" post={async () => {}} onClose={() => {}} />);
  expect(screen.queryByRole('button', { name: SEND })).toBeNull();
});
