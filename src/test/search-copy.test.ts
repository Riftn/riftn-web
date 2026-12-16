import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { listingPreview, postSummary, profileSummary, requestPreview, searchCopy, searchDocument } from '../../server/search-copy.js';

describe('public search results', () => {
  it('keeps short item descriptions and gives shoppers useful context', () => {
    const { title, description } = listingPreview('Cup', 'Art', 'Hand painted');
    expect(title).toContain('Cup, Art');
    expect(title.length).toBeGreaterThanOrEqual(30);
    expect(description).toMatch(/^Hand painted.*price.*availability/);
    expect(description.length).toBeGreaterThanOrEqual(90);
    expect(description.length).toBeLessThanOrEqual(160);
    expect(listingPreview('Cup', 'Art', description).description).toBe(description);
  });
  it('keeps the topic of short public entries in the summary', () => {
    const store = searchCopy('/stores/abc', 'en', 'Ceramics | Riftn Stores', 'Pottery');
    expect(store.title).toContain('Ceramics');
    const request = requestPreview('Captions', 'Add subtitles', 'planned');
    expect(request.description).toContain('planned');
    for (const text of [store.description, request.description, profileSummary('ava', 'Potter'), postSummary('Hello', 'Hi', '42')]) {
      expect(Array.from(text).length).toBeGreaterThanOrEqual(110);
      expect(Array.from(text).length).toBeLessThanOrEqual(160);
    }
  });
  it('repairs a post without a main landmark and keeps the card title escaped', () => {
    const input = '<title>Post #43 by A &amp; B on Riftn</title><meta property="og:title" content="Old"><body><img data-alt="label"></body>';
    const output = searchDocument(input, '/app/post/43', 'en', '43');
    expect(output).toContain('<body><h1>Post #43 by A &amp; B on Riftn</h1>');
    expect(output).toContain('<img alt="Post #43 by A &amp; B on Riftn"');
    expect(output).toContain('property="og:title" content="Post #43 by A &amp; B on Riftn | Creator Posts and Replies"');
  });
  it.each([['/pricing', 'ar'], ['/docs/guidelines', 'es'], ['/leaderboard', 'en'], ['/builder', 'en']])('expands the %s title in %s', (route, lang) => {
    expect(Array.from(searchCopy(route, lang, 'Riftn', '').title).length).toBeGreaterThanOrEqual(40);
  });
  it('keeps translated titles and descriptions distinct and within the search limits', () => {
    type Page = { title: string; description: string };
    const pages: Record<string, Record<string, Page>> = JSON.parse(
      readFileSync(resolve(__dirname, '../../public/seo-i18n.json'), 'utf8'),
    );
    const owners = new Map<string, string>();
    const summaries = new Map<string, string>();
    const escape = (text: string) => text.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    for (const [route, languages] of Object.entries(pages)) {
      for (const [lang, page] of Object.entries(languages)) {
        const { title, description } = searchCopy(route, lang, page.title, page.description);
        const key = title.trim().toLowerCase();
        const label = route + ' (' + lang + ')';
        expect(owners.get(key), label + ' shares ' + title).toBeUndefined();
        owners.set(key, label);
        const summaryKey = description.trim().toLowerCase();
        expect(summaries.get(summaryKey), label + ' shares a description').toBeUndefined();
        summaries.set(summaryKey, label);
        expect(Array.from(title).length, label).toBeGreaterThanOrEqual(lang === 'en' ? 30 : 15);
        expect(Array.from(title).length, label).toBeLessThanOrEqual(70);
        expect(Array.from(description).length, label).toBeGreaterThanOrEqual(lang === 'en' ? 90 : 25);
        expect(Array.from(description).length, label).toBeLessThanOrEqual(160);
        expect(searchCopy(route, lang, title, description), label).toEqual({ title, description });
        const input = '<title>' + escape(page.title) + '</title><meta name="description" content="' + escape(page.description) + '">';
        const output = searchDocument(input, route, lang.replace('_', '-'), '', '', false, true);
        expect(output, label).toBe('<title>' + escape(title) + '</title><meta name="description" content="' + escape(description) + '">');
      }
    }
  });
  it('fits dynamic previews without splitting a word or emoji', () => {
    const input = '🎙️ Live '.repeat(30);
    for (const snippet of [postSummary('Live', input, '8444'), profileSummary('host', input)]) {
      expect(Array.from(snippet).length).toBeLessThanOrEqual(160);
      expect(snippet).toMatch(/(?:Live|🎙️)…$/u);
    }
  });
  it('keeps a complete sentence and preserves markup outside the search preview', () => {
    const lead = 'Riftn est un réseau social ouvert qui permet aux créateurs de publier des vidéos et de partager des directs.';
    const long = lead + ' ' + 'Suite du texte. '.repeat(10);
    const html = '<title>Les vidéos sur Riftn</title><meta name="description" content="' + long + '"><p>' + long + '</p>';
    const result = searchDocument(html, '/example', 'fr', '', '', false, true);
    expect(result).toContain('content="' + lead + ' Suite du texte. Suite du texte. Suite du texte."');
    expect(result).toContain('<p>' + long + '</p>');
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
