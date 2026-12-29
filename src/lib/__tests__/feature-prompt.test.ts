import { describe, expect, it } from 'vitest';
import { promptSection, featurePromptCategory, featurePromptFields, isRequestBoardCommand } from '../feature-prompt';

describe('prompt request compatibility', () => {
  it('files a broken thing as a bug and an idea as a feature', () => {
    expect(featurePromptCategory('The Buy button is missing on iPhone')).toBe('bug_fix');
    expect(featurePromptCategory('Upload doesn’t work, please fix')).toBe('bug_fix');
    expect(featurePromptCategory('Let us choose three pinned posts')).toBe('new_feature');
  });
  it('posts without a separate title and preserves the entire prompt', () => {
    expect(featurePromptFields('  Pin our posts\nLet us choose three favourites.  ')).toEqual({
      title: 'Pin our posts', description: 'Pin our posts\nLet us choose three favourites.',
    });
  });
  it('bounds the generated heading without truncating the request or splitting emoji', () => {
    const prompt = 'a'.repeat(99) + '🙂 more context';
    const row = featurePromptFields(prompt);
    expect(row.title).toBe('a'.repeat(99));
    expect(row.description).toBe(prompt);
  });
  it('retains an optional title and bug device details', () => {
    expect(featurePromptFields('  Upload freezes  ', ' Upload bug ', ' Android 15 ')).toEqual({
      title: 'Upload bug', description: 'Upload freezes\n\nDevice & OS: Android 15',
    });
  });

  it('routes a board request mentioning video generation to chat', () => {
    expect(isRequestBoardCommand('Add a request to generate longer videos')).toBe(true);
    expect(isRequestBoardCommand('Post this bug to the Requests board')).toBe(true);
    expect(isRequestBoardCommand('Generate a video for my last request')).toBe(false);
  });
});

it('routes private prompts to the section for their current status', () => {
  expect(['open', 'under_review', 'planned', 'in_progress', 'completed', 'shipped', 'declined'].map(promptSection))
    .toEqual(['requests', 'requests', 'requests', 'shipping', 'shipped', 'shipped', 'declined']);
});
