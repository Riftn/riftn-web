import { expect, it } from 'vitest';
import { missingCards, rememberCard, selectMemories } from '../../supabase/functions/_shared/assistant-context';

it('prioritizes relevant context over unrelated recent notes and bounds the result', () => {
  const rows = Array.from({ length: 20 }, (_, i) => ({
    content: i === 19 ? 'Records piano tracks' : 'Plays games', importance: 5, updated_at: '2026-01-01', memory_type: 'interest',
  }));
  const notes = selectMemories(rows, 'What about my piano?');
  expect(notes).toHaveLength(12);
  expect(notes[0].note).toBe('Records piano tracks');
});

it('recovers missing review links without accepting external, failed or repeated ones', () => {
  const cards = new Set<string>();
  const confirmUrl = 'https://riftn.com/app/assistant?action=0123456789abcdef01234567';
  rememberCard(cards, { confirmUrl, error: 'failed' });
  rememberCard(cards, { confirmUrl: confirmUrl.replace('riftn.com', 'example.org') });
  expect(cards.size).toBe(0);
  rememberCard(cards, { confirmUrl });
  rememberCard(cards, { confirmUrl });
  expect(cards.size).toBe(1);
  expect(missingCards(cards, 'Review it')).toContain(confirmUrl);
  expect(missingCards(cards, confirmUrl)).toBe('');
});
