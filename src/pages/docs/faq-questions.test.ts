import { describe, expect, it } from 'vitest';
import en from '@/i18n/locales/en.json';
import { en as docs } from '@/i18n/en';
import { FAQ_QUESTIONS } from './faq-questions';

describe('FAQ questions', () => {
  it('lists every question once, each with the day its answer changed', () => {
    const keys = FAQ_QUESTIONS.map((question) => question.key);
    expect(new Set(keys).size).toBe(keys.length);
    for (const { key, updated } of FAQ_QUESTIONS) {
      expect(updated).toMatch(/^\d{4}-\d\d-\d\d$/);
      expect(key.match(/^q\d+$/) ? (docs.faq as Record<string, string>)[key] : (en.livingFaq as Record<string, string>)[key]).toBeTruthy();
    }
  });

  it('keeps every docs question except the retired marketplace one', () => {
    const asked = Object.keys(docs.faq).filter((key) => /^q\d+$/.test(key) && key !== 'q16').sort();
    expect(FAQ_QUESTIONS.map((question) => question.key).filter((key) => /^q\d+$/.test(key)).sort()).toEqual(asked);
  });
});
