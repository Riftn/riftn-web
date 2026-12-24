import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { covers } from './day';
import { desks } from './floor';
import { gestures, moodOf, moods, reactions, wantsAnswer } from './reactions';

describe('how the team reacts to what you type', () => {
  it('has something for everyone to say and do in every mood, and nobody says the same thing twice', () => {
    expect(reactions).toHaveLength(5);
    for (const mood of moods) expect(gestures[mood].length, mood).toBeGreaterThan(1);
    for (const lines of reactions) {
      for (const mood of moods) expect(lines[mood].length, mood).toBeGreaterThan(1);
      const all = moods.filter(mood => mood !== 'dodge').flatMap(mood => lines[mood]);
      expect(all.filter((line, i) => all.indexOf(line) !== i)).toEqual([]);
      expect(all.filter(line => line.length > 90)).toEqual([]);
      expect(lines.added[0]).toMatch(/^System is what system does/);
      expect(lines.dodge[0]).toMatch(/^System is what system does/);
    }
  });
  it.each([
    ['hey everyone', 'greet'], ['thank you so much!', 'thanks'], ['hahaha', 'laugh'], ['I am so tired today', 'tired'], ['gracias', 'thanks'], ['شكرا', 'thanks'], ['test', 'test'],
    ['happy birthday Kai', 'birthday'], ['merry christmas', 'festive'], ['this makes no sense', 'confused'], ['nope', 'disagree'], ['👍', 'agree'], ['are you a robot?', 'who'], ['the bridge is long', undefined],
  ])('%s: %s', (text, mood) => expect(moodOf(text)).toBe(mood));
  it('keeps real answers for questions and wishes', () => {
    for (const text of ['what are you working on?', 'please add a sleep timer to music', 'the app crashes when I open stories', 'how do I earn tokens', 'thanks, can you also fix the search on my profile page?']) expect(wantsAnswer(text), text).toBe(true);
    for (const text of ['thanks!', 'hello there', 'good job robots', 'lol', 'I love this place', 'are you real?']) expect(wantsAnswer(text), text).toBe(false);
  });
});

it('sends you to someone who is really there while they are at lunch', () => {
  reactions.forEach(({ lunch }, who) => {
    const others = desks.map(({ name }) => name).filter((_, i) => i !== who);
    for (const line of lunch) {
      const named = others.filter(name => line.includes(name));
      expect(named.length, line).toBeGreaterThan(0);
      for (const name of named) expect(covers[who].map(i => desks[i].name), line).toContain(name);
    }
  });
});

it('has twenty ways for Kai to get his television', () => {
  const scenes: { id: string; said: [number, string][]; on: number }[] = JSON.parse(readFileSync('public/hq/scenes/tv.json', 'utf8'));
  expect(scenes.map(({ id }) => id)).toEqual(Array.from({ length: 20 }, (_, i) => 'tv-' + String(i).padStart(3, '0')));
  expect(new Set(scenes.flatMap(({ said }) => said.map(([, words]) => words))).size).toBeGreaterThan(140);
  for (const { said, on } of scenes) {
    expect(said[0][0]).toBe(2); expect(said[on][0]).toBe(4); expect(on).toBeGreaterThan(3);
    expect(said.every(([who, words]) => (who === 2 || who === 4) && words.length <= 110)).toBe(true);
  }
});

it('hands the server the very same lines, since it reads them out', () => {
  expect(JSON.parse(readFileSync('public/hq/reactions.json', 'utf8'))).toEqual(reactions);
});
