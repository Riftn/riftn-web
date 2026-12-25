import { expect, it } from 'vitest';
import type { UserSkill } from '@/hooks/use-user-skills';
import { extractSlashSkill, matchSkill } from '@/lib/skills/matchTriggerPhrases';

const image = { kind: 'image', slug: 'studio', trigger_phrases: ['riftn'] } as UserSkill;

it('keeps brand mentions in conversation and action requests', () => {
  for (const text of [
    'What is the latest public feature request marked shipped on Riftn?',
    'For this Riftn continuity test, please remember my project name.',
    'Follow @riftn',
  ]) expect(matchSkill(text, [image])).toBeNull();
});

it('preserves deliberate imagery, explicit commands and chat skills', () => {
  expect(matchSkill('Create a Riftn poster', [image])).toBe(image);
  expect(extractSlashSkill('/studio Riftn', [image]).skill).toBe(image);
  const chat = { ...image, kind: 'chat' as const };
  expect(matchSkill('What is Riftn?', [image, chat])).toBe(chat);
});