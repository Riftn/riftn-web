import { describe, expect, it } from 'vitest';
import { pageFileLists, runsWith } from './page-file-lists';

const chunk = (...imports: string[]) => ({ type: 'chunk', imports });
const files = {
  'entry.js': chunk('react.js', 'feed.js'),
  'feed.js': chunk('react.js', 'card.js'),
  'card.js': chunk('feed.js'),
  'react.js': chunk(),
  'profile.js': chunk('react.js', 'card.js', 'tabs.js'),
  'tabs.js': chunk(),
  'small.js': chunk('react.js'),
};

describe('page file lists', () => {
  it('finds every file that runs before a file, also through a circle', () => {
    expect([...runsWith(files, 'entry.js')].sort()).toEqual(['card.js', 'entry.js', 'feed.js', 'react.js']);
  });

  it('asks only for files that are not running yet', () => {
    const lists = pageFileLists();
    lists.plugin.generateBundle.handler.call({} as never, {} as never, files as never, false);
    const wants = (file: string, all: string[], hostId = 'feed.js') => lists.resolveDependencies(file, all, { hostId, hostType: 'js' });
    expect(wants('profile.js', ['profile.js', 'react.js', 'card.js', 'tabs.js', 'profile.css'])).toEqual(['profile.js', 'tabs.js', 'profile.css']);
    expect(wants('small.js', ['small.js', 'react.js'])).toEqual([]);
  });

  it('leaves the lists in the html alone', () => {
    expect(pageFileLists().resolveDependencies('entry.js', ['react.js'], { hostId: 'index.html', hostType: 'html' })).toEqual(['react.js']);
  });
});
