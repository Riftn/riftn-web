import { expect, it } from 'vitest';
import { nextChat, placeOf } from './chats';
import { hear, note, write } from './chat-log';
import { wantsAnswer, wishes } from './reactions';

it('knows where a chat is kept, and nothing else', () => {
  expect(placeOf('1-2-026')).toEqual({ pair: '1-2', at: 26 });
  for (const wrong of ['', '5-1-000', '1-2-', '../1-2-001', '1-2-26', '1-2-0001']) expect(placeOf(wrong)).toBeUndefined();
});

it('tells the story in order, starts it again at the end, and draws the rest from a bag', () => {
  const index = { '0-1': 25, '1-2': 50, '3-4': 0 };
  expect(nextChat(index, 7, () => 0, () => 0)).toBe('1-2-007');
  expect(nextChat(index, 50, () => 0, () => 0)).toBe('1-2-000');
  expect(nextChat({ '1-2': 400 }, 100, () => 0, () => 0)).toBe('1-2-000');
  expect(nextChat({ '1-2': 400 }, 7, () => 5, () => 0.9)).toBe('1-2-105');
  const bags: string[] = [];
  expect(nextChat(index, 7, bag => { bags.push(bag); return 0; }, () => 0.9)).toBe('0-1-000');
  expect(bags).toEqual(['chat 0-1']);
  expect(nextChat({}, 0, () => 0)).toBeUndefined();
});

it('keeps an answer apart from the same words of your own', () => {
  const lines = note(write([], 'me', 'hello'), 'Echo', 'hello'), heard = hear(lines, [{ id: 4, from: 'me', name: 'Me', text: 'hello' }], new Set(['me']));
  expect(heard).toHaveLength(2);
  expect(heard.find(line => line.from === 'team Echo')?.no).toBeUndefined();
});

it('tells a wish from a feeling', () => {
  expect(wishes('please add a sleep timer')).toBe(true);
  expect(wishes('thanks')).toBe(false);
  expect(wantsAnswer('thank you so much')).toBe(false);
  expect(wantsAnswer('what is being built?')).toBe(true);
});
