import { render } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { CallNoteCard } from '@/components/app/chat/calls/CallNoteCard';
import { shouldShowCallCard } from '@/lib/dm-call-notice';

vi.mock('@/contexts/CallContext', () => ({ useCall: () => ({}) }));
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string) => key }) }));

it('shows the phone and duration for a completed call without a peer action', () => {
  const row = { msgType: 'tip', content: '📞 Voice call ended · 02:14' };
  const view = render(shouldShowCallCard(row)
    ? <CallNoteCard content={row.content} time="12:00" isOwn={false} />
    : null);
  expect(view.container.querySelector('.call-card__icon .lucide-phone')).not.toBeNull();
  expect(view.container.textContent).toContain('02:14');
  expect(view.queryByRole('button')).toBeNull();
});
