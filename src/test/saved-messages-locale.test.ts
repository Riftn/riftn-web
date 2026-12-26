import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';

it.each(['ar', 'en', 'es', 'fr', 'ku', 'nl', 'tr'])('localizes the saved thread and folder list in %s', language => {
  const locale = JSON.parse(readFileSync(`src/i18n/locales/${language}.json`, 'utf8'));
  for (const key of [
    'dm.savedMessages', 'dm.noSavedMessages', 'dm.conversation', 'messages.typeMessage',
    'savedFolders.emptyHint', 'savedFolders.byChat', 'savedFolders.byDate', 'savedFolders.you',
  ]) {
    expect(locale).toHaveProperty(key, expect.stringMatching(/\S/));
  }
  if (language === 'tr') expect(locale.dm.savedMessages).toBe('Kaydedilen Mesajlar');
});
