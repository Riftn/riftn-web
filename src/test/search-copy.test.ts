import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { searchCopy, searchDocument } from '../../server/search-copy.js';

describe('public search results', () => {
  it('keeps titles distinct across the published page and language combinations', () => {
    type Page = { title: string; description: string };
    const pages: Record<string, Record<string, Page>> = JSON.parse(
      readFileSync(resolve(__dirname, '../../public/seo-i18n.json'), 'utf8'),
    );
    const owners = new Map<string, string>();
    for (const [route, languages] of Object.entries(pages)) {
      for (const [lang, page] of Object.entries(languages)) {
        const { title, description } = searchCopy(route, lang, page.title, page.description);
        const key = title.trim().toLowerCase();
        const label = route + ' (' + lang + ')';
        expect(owners.get(key), label + ' shares ' + title).toBeUndefined();
        owners.set(key, label);
        if (lang === 'en') {
          expect(title.length, label).toBeGreaterThanOrEqual(30);
          expect(description.length, label).toBeGreaterThanOrEqual(90);
        }
      }
    }
  });
  it.each(['/', '/stores', '/fractions', '/creators'])('distinguishes all published languages for %s', route => {
    const titles = ['ar','en','es','fr','nl','tr'].map(lang => searchCopy(route, lang, 'Riftn', '').title);
    expect(new Set(titles).size).toBe(6);
    for (const title of titles) expect(title.length).toBeGreaterThanOrEqual(30);
  });
  it('leaves translated article copy intact', () => {
    expect(searchCopy('/guides/example', 'fr', 'Les réseaux sociaux', 'Guide').title).toBe('Les réseaux sociaux');
  });
  it('distinguishes repeated broadcasts and repairs missing post markup without replacing existing alt text', () => {
    const doc = '<title>Alex &amp; DJ is live</title><meta name="description" content="Live"><main><img src="cover"><img alt="DJ"><img alt=""></main>';
    const render = (id: string) => searchDocument(doc, '/app/post/' + id, 'en', id, '', true);
    const first = render('6296');
    expect(first.match(/<title>.*?<\/title>/)?.[0]).not.toBe(render('6734').match(/<title>.*?<\/title>/)?.[0]);
    expect(first).toContain('<h1>Alex &amp; DJ is live</h1>');
    expect(first).toContain('<img alt="Alex &amp; DJ is live" src="cover"><img alt="DJ"><img alt="">');
    expect(first.match(/name="description" content="([^"]*)"/)?.[1].length).toBeGreaterThan(90);
  });
});
