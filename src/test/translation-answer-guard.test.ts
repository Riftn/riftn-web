import { describe, expect, it } from 'vitest';
import { answersInsteadOfTranslating, losesTurkishNever } from '../../supabase/functions/translate-text/quality';

const REQUEST = 'Additionally, translations into other languages must be accurate and preserve the original meaning. For example, the phrase "kahbe rüzgârı" was incorrectly translated as "Mecca wind".';

describe('answersInsteadOfTranslating', () => {
  it('rejects a bulleted, bolded answer to the text', () => {
    const output = 'Lütfen aşağıdaki metni **dikkatlice** Türkçe\'ye çevirin:\n\n- **Kahbe rüzgârı** ifadesinin yanlış olarak çevrilmesi gibi hataları düzeltin.';
    expect(answersInsteadOfTranslating(REQUEST, output)).toBe(true);
  });

  it('rejects an output several times longer than the text', () => {
    expect(answersInsteadOfTranslating('Bu çeviri yanlış, lütfen düzeltin.', 'x '.repeat(80))).toBe(true);
  });

  it('accepts a plain translation', () => {
    const output = 'Ayrıca diğer dillere yapılan çeviriler doğru olmalı ve asıl anlamı korumalı. Örneğin "kahbe rüzgârı" ifadesi yanlışlıkla "Mecca wind" olarak çevrildi.';
    expect(answersInsteadOfTranslating(REQUEST, output)).toBe(false);
  });

  it('keeps lists and bold the author wrote', () => {
    expect(answersInsteadOfTranslating('- **one** thing\n- two things here', '- **bir** şey\n- iki şey burada')).toBe(false);
  });

  it('lets short Chinese text grow into English', () => {
    expect(answersInsteadOfTranslating('浏览时为什么老是重复内容呢朋友们大家好', 'Why does browsing always show repeated content? Hello friends and everyone, here we go')).toBe(false);
  });
});

describe('losesTurkishNever', () => {
  it.each(['Asla pes et!', 'Bugün güzeldi. Asla pes et! 💪', 'HİÇBİR ZAMAN VAZGEÇ'])('rejects "%s"', (output) => {
    expect(losesTurkishNever(output, 'tr')).toBe(true);
  });

  it.each([
    'Asla pes etme!', 'Asla vazgeçmeyin.', 'Bunu asla unutmam', 'Hiçbir zaman geç değil', 'Asla olmaz',
    'Asla!', 'Asla, ama asla!', 'Hiç asla dedin mi?', 'Pes et!',
  ])('accepts "%s"', (output) => {
    expect(losesTurkishNever(output, 'tr')).toBe(false);
  });

  it('only reads Turkish', () => {
    expect(losesTurkishNever('Asla pes et!', 'az')).toBe(false);
  });
});
