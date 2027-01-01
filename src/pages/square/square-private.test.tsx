import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { PerspectiveCamera, Vector3 } from 'three';
import { GroupAsk, WhoPanel } from './InPrivate';
import { SquareChat, type Call } from './SquareChat';
import { overheads } from './tags';
import type { Group, SquareLine } from './useSquare';
import { HAIL, hailed } from './who';
import type { Line } from './wire';

vi.mock('react-i18next', async original => ({ ...await original<object>(), useTranslation: () => ({ t: (key: string, or?: string | { defaultValue: string; name?: string }) => typeof or === 'object' ? or.defaultValue.replace('{{name}}', or.name ?? '') : or ?? key, i18n: { language: 'en' } }) }));
vi.mock('@/components/app/modals/ReportModal', () => ({ ReportModal: ({ notice, send }: { notice: React.ReactNode; send: (reason: string, note: string) => Promise<void> }) => <div role="dialog">{notice}<button onClick={() => void send('spam', 'again')}>Send it</button></div> }));
afterEach(cleanup);

vi.mock('@/components/app/TranslatableText', () => ({ translateForReading: vi.fn(async () => 'Good morning') }));

it('translates a public message only on request and keeps whispers and groups out', async () => {
  const { translateForReading } = await import('@/components/app/TranslatableText');
  render(chat(square({ lines: [
    { id: 1, n: 1, name: '@mal', text: 'Bonjour' },
    { id: 2, n: 1, name: '@mal', text: 'private', to: ava },
    { id: 3, n: 2, name: '@ava', text: 'team', group: true },
  ] }), {}));
  expect(translateForReading).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole('button', { name: 'Translate' }));
  await screen.findByText('Good morning');
  expect(translateForReading).toHaveBeenCalledWith('Bonjour', 'en');
  fireEvent.click(screen.getByRole('button', { name: 'Original' }));
  expect(screen.getByText('Bonjour')).toBeTruthy();
  expect(translateForReading).toHaveBeenCalledTimes(1);
});

const ava = { n: 2, name: '@ava' };
const square = (more: object = {}) => ({
  state: 'in', me: { n: 1, name: '@mal', signedIn: true }, lines: [] as Line[], hasEarlier: false, group: null as Group | null, invited: [], earlier: vi.fn(),
  say: vi.fn(async () => undefined), whisper: vi.fn(async () => undefined), sayGroup: vi.fn(async () => undefined), invite: vi.fn(async () => undefined), answer: vi.fn(async () => undefined), hush: vi.fn(async () => undefined), block: vi.fn(async () => undefined), report: vi.fn(async () => undefined), ungroup: vi.fn(async () => undefined), ...more,
}) as unknown as SquareLine;
const chat = (line: SquareLine, call?: Call, onName = vi.fn()) => <SquareChat square={line} refused={why => why} signIn={vi.fn()} call={call} onName={onName} />;
const write = async (text: string) => {
  const box = screen.getByRole('textbox');
  fireEvent.change(box, { target: { value: text } });
  await act(async () => { fireEvent.submit(box.closest('form')!); });
};

describe('tapping a person', () => {
  const camera = new PerspectiveCamera(50, 1000 / 600, 0.1, 400); camera.position.set(0, 2.5, 10); camera.lookAt(0, 1.2, 0); camera.updateMatrixWorld();
  const at = (x: number, y: number, z: number) => { const spot = new Vector3(x, y, z).project(camera); return [(spot.x + 1) * 500, (1 - spot.y) * 300] as const; };
  const tap = (x: number, y: number, z: number, people: { n: number; x: number; z: number; high: number }[]) => hailed(...at(x, y, z), 1000, 600, camera, people)?.n;
  const one = { n: 2, x: 1, z: 0, high: 1.8 }, behind = { n: 3, x: 1, z: -4, high: 1.8 };
  it('finds whoever is there, from head to foot, and the nearer of two', () => {
    for (const y of [0.1, 1, 1.7]) expect(tap(1, y, 0, [behind, one])).toBe(2);
    expect(tap(3, 1, 0, [one])).toBeUndefined();
    expect(tap(1, 3.4, 0, [one])).toBeUndefined();
  });
  it('leaves out who is behind you or too far off to read', () => {
    expect(tap(1, 1, 0, [{ ...one, z: 20 }])).toBeUndefined();
    expect(tap(1, 1, 10 - HAIL - 2, [{ ...one, z: 10 - HAIL - 2 }])).toBeUndefined();
  });
});

describe('what you can do with somebody', () => {
  const panel = (line: SquareLine, who = ava, signIn = vi.fn(), onWhisper = vi.fn()) => {
    render(<WhoPanel who={who} head={{ current: () => {} }} square={line} refused={why => `no: ${why}`} signIn={signIn} onWhisper={onWhisper} onClose={vi.fn()} />);
    return { signIn, onWhisper };
  };
  it('whispers to them or asks them into a group', async () => {
    const line = square(), { onWhisper } = panel(line);
    fireEvent.click(screen.getByText('Whisper')); expect(onWhisper).toHaveBeenCalledWith(ava);
    fireEvent.click(screen.getByText('Invite to group')); await screen.findByText('Invitation sent');
    expect(line.invite).toHaveBeenCalledWith(ava);
  });
  it('says why not', async () => {
    panel(square({ invite: vi.fn(async () => 'closed') }));
    fireEvent.click(screen.getByText('Invite to group')); await screen.findByText('no: closed');
  });
  it('asks a guest to sign in, and offers nothing with a visitor', () => {
    const { signIn, onWhisper } = panel(square({ me: { n: 1, signedIn: false } }));
    fireEvent.click(screen.getByText('Whisper')); fireEvent.click(screen.getByText('Invite to group'));
    expect(signIn).toHaveBeenCalledTimes(2); expect(onWhisper).not.toHaveBeenCalled();
    cleanup(); panel(square(), { n: 4, name: 'Guest 1A2B' });
    expect(screen.queryByRole('button')).toBeNull();
  });
  it('answers an invitation', async () => {
    const line = square(), joined = vi.fn();
    render(<GroupAsk from={{ id: 'x', n: 2, name: '@ava', size: 1, at: 0 }} square={line} refused={why => why} onJoined={joined} />);
    fireEvent.click(screen.getByText('Join')); await waitFor(() => expect(joined).toHaveBeenCalled());
    expect(line.answer).toHaveBeenCalledWith('x', true);
  });
});

describe('writing in private', () => {
  it('sends to the person who was picked, and to everyone only when asked to', async () => {
    const line = square(); render(chat(line, { who: ava }));
    await write('psst'); expect(line.whisper).toHaveBeenCalledWith(ava, 'psst'); expect(line.say).not.toHaveBeenCalled();
    fireEvent.click(screen.getByText('Everyone')); await write('hello all');
    expect(line.say).toHaveBeenCalledWith('hello all'); expect(line.whisper).toHaveBeenCalledTimes(1);
  });
  it('keeps private words private when the person or the group has gone', async () => {
    const line = square({ whisper: vi.fn(async () => 'gone') }); render(chat(line, { who: ava }));
    await write('psst'); expect(screen.getByRole('alert').textContent).toBe('gone');
    expect((screen.getByRole('textbox') as HTMLTextAreaElement).value).toBe('psst'); expect(line.say).not.toHaveBeenCalled();
    cleanup();
    const together = square({ group: { people: [{ name: '@mal', here: true }, { name: '@ava', here: false }] } }), over = square({ sayGroup: vi.fn(async () => 'gone') }), call = {};
    const { rerender } = render(chat(together, call)); expect(screen.getByText('Group').textContent).toBe('Group1');
    rerender(chat(over, call)); await write('are you there');
    expect(over.sayGroup).toHaveBeenCalled(); expect(over.say).not.toHaveBeenCalled(); expect(screen.getByRole('alert').textContent).toBe('You are not in a group any more');
  });
  it('shows who a line is for, and opens the options from a name', () => {
    const named = vi.fn(), whisper: Line = { id: 2, n: 2, name: '@ava', text: 'psst', to: { n: 1, name: '@mal' } };
    render(chat(square({ lines: [{ id: 1, n: 1, name: '@mal', text: 'hi', to: ava }, whisper, { id: 3, n: 3, name: '@noor', text: 'team', group: true }, { id: 4, n: 3, name: '@noor', text: 'all' }] }), {}, named));
    for (const words of ['Whisper to @ava', 'Whisper to you', 'Only your group']) expect(screen.getByText(words)).toBeTruthy();
    expect(document.querySelectorAll('.square-chat-line[data-private]')).toHaveLength(3);
    fireEvent.click(screen.getByText('@ava')); expect(named).toHaveBeenCalledWith(whisper);
  });
  it('reports or blocks somebody from a private line, and from no other', async () => {
    const whisper: Line = { id: 2, n: 2, name: '@ava', text: 'nasty', to: { n: 1, name: '@mal' } }, line = square({ lines: [whisper, { id: 3, n: 1, name: '@mal', text: 'mine', to: ava }, { id: 4, n: 2, name: '@ava', text: 'all' }] });
    render(chat(line, {})); fireEvent.click(screen.getByRole('button', { name: 'Report or block' }));
    fireEvent.click(screen.getByText('Report'));
    expect(screen.getByRole('dialog').textContent).toContain('nasty'); expect(screen.getByRole('dialog').textContent).toContain('This message is sent with your report');
    expect(line.report).not.toHaveBeenCalled();
    fireEvent.click(screen.getByText('Send it')); expect(line.report).toHaveBeenCalledWith(whisper, 'spam', 'again');
    fireEvent.click(screen.getByText('Block')); expect(line.block).not.toHaveBeenCalled();
    fireEvent.click(screen.getByText('Block @ava?')); await screen.findByText('@ava is blocked');
    expect(line.block).toHaveBeenCalledWith(whisper);
  });
  it('marks a private bubble', () => {
    const over = document.createElement('div'), label = overheads(() => 'Ava', n => n === 2), tag = { x: 1, y: 1, size: 1 };
    label(over, [{ n: 2, ...tag, line: 'psst' }, { n: 3, ...tag, line: 'hi' }]);
    expect([...over.children].map(one => one.hasAttribute('data-private'))).toEqual([true, false]);
  });
});
