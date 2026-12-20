import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { EventPlanner } from '@/components/app/events/EventPlanner';
import { CommunityChoices } from '@/components/app/communities/CommunityChoices';
import { parseChoices, singleBallot } from '@/lib/community-choices';

const event = (id: number, title: string) => ({
  event_number: id, title, starts_at: '2099-06-03T08:30:00Z', ends_at: null,
  is_private: false, gate_fee: 0, community_id: 'room-' + id,
});
const events = [
  event(1, 'Radio session'), event(2, 'Garden walk'),
  { ...event(3, 'Private chat'), is_private: true },
  { ...event(4, 'Paid session'), gate_fee: 1 },
];
const games = parseChoices(singleBallot('Ski, Rally, Chess\nChess, Rally, Puzzle', 'fr', true)!, 'en')!;

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('community planning controls', () => {
  it('lets a voter choose an overlapping game and disables choices on a read-only rerender', () => {
    const respond = vi.fn();
    const view = render(<CommunityChoices language="en" options={games} respond={respond} />);
    fireEvent.click(screen.getByRole('button', { name: /Single choice/ }));
    expect(screen.queryByText('Ski')).toBeNull();
    expect(screen.queryByText('Puzzle')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /Chess/ }));
    expect(respond).toHaveBeenCalledWith('❤️');
    view.rerender(<CommunityChoices language="en" options={games} address="reader" reactions={{ '❤️': ['reader'] }} />);
    const selected = screen.getByRole('button', { name: /Chess/ });
    expect(selected.getAttribute('aria-pressed')).toBe('true');
    expect(selected.hasAttribute('disabled')).toBe(true);
    fireEvent.click(selected);
    expect(respond).toHaveBeenCalledTimes(1);
  });

  it('shows conflicts only for selected events, exports a redacted file and clears on account change', async () => {
    const received: Blob[] = [];
    vi.stubGlobal('URL', class extends URL {
      static createObjectURL(blob: Blob) { received.push(blob); return 'blob:calendar'; }
      static revokeObjectURL() {}
    });
    const save = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined);
    const view = render(<EventPlanner key="one" events={events} language="en" />);
    fireEvent.click(screen.getByText('Plan my calendar'));
    expect(screen.queryByText('Private chat')).toBeNull();
    expect(screen.queryByText('Paid session')).toBeNull();
    const download = () => screen.getByRole('button', { name: /Export calendar/ });
    expect(download().hasAttribute('disabled')).toBe(true);
    fireEvent.click(screen.getByText('Radio session'));
    expect(screen.queryByText('Overlaps another selection')).toBeNull();
    fireEvent.click(screen.getByText('Garden walk'));
    expect(screen.getAllByText('Overlaps another selection')).toHaveLength(2);
    fireEvent.click(download());
    expect(save).toHaveBeenCalledTimes(1);
    expect(received[0].type).toMatch(/text\/calendar/);
    const read = (file: Blob) => new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result));
      reader.onerror = reject;
      reader.readAsText(file);
    });
    const redacted = await read(received[0]);
    expect(redacted.match(/BEGIN:VEVENT/g)).toHaveLength(2);
    expect(redacted).not.toMatch(/Radio session|Garden walk|Private chat|Paid session/);
    fireEvent.click(screen.getByText('Include event titles'));
    view.rerender(<EventPlanner key="one" language="en" events={[events[0], { ...events[1], is_private: true }]} />);
    fireEvent.click(download());
    const titled = await read(received[1]);
    expect(titled).toContain('SUMMARY:Radio session');
    expect(titled).not.toContain('Garden walk');
    view.rerender(<EventPlanner key="two" language="en" events={events} />);
    fireEvent.click(screen.getByText('Plan my calendar'));
    expect(download().hasAttribute('disabled')).toBe(true);
    expect((screen.getByLabelText('Include event titles') as HTMLInputElement).checked).toBe(false);
  });
});
