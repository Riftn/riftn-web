import { expect, it } from 'vitest';
import { previousProfile } from '../../supabase/functions/general-ai-chat/profile-followup';

it('uses only the previous user handle for a clear profile follow-up', () => {
  const resolve = (content: string, query = 'And their posts?') => previousProfile(query, [
    { role: 'user', content }, { role: 'assistant', content: '@another' }, { role: 'user', content: query },
  ]);
  expect(resolve('Who is @sam.j?')).toBe('sam.j');
  expect(resolve('Compare @a and @b')).toBeNull();
  expect(resolve('Who is @sam?', 'Send them money')).toBeNull();
  expect(resolve('Email name@example.com')).toBeNull();
});
