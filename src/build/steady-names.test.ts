import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { waitForNames, type CodeWindow } from '@/boot/code-names';
import { listScript, nameByText, shortNames } from './steady-names';

/** A build, as the bundler writes it: every name carries a part that moves with the text, and so with the names in it. */
const build = (homeCode: string, part: string) => ({
  [`index-entry${part}.js`]: `import"./react-reactt00.js";import("./Home-home0${part}.js");const m=["assets/Home-home0${part}.js","assets/Home-style${part}.css"]`,
  [`Home-home0${part}.js`]: `import"./react-reactt00.js";${homeCode};new Worker("/assets/snow-worker00.js")`,
  [`Home-style${part}.css`]: '.a{color:red}',
  'react-reactt00.js': 'import"./scheduler-schedul0.js"',
  'scheduler-schedul0.js': 'export{}',
});
const isLibrary = (file: string) => /^(react|scheduler)-/.test(file);
const named = (homeCode: string, part: string) => {
  const files = build(homeCode, part);
  const bundle = Object.fromEntries(Object.keys(files).map(file => [`assets/${file}`, { type: file.endsWith('.css') ? 'asset' : 'chunk', moduleIds: [`/app/${file}`] }]));
  return nameByText(new Map(Object.entries(files)), shortNames(bundle, '/app'), isLibrary);
};
const names = (result: ReturnType<typeof named>) => Object.fromEntries([...result.files.values()].map(({ name }) => [name.replace(/-.{8}\.(\w+)$/, '.$1'), name]));

describe('steady file names', () => {
  it('gives a new name to the changed file only', () => {
    const [before, after] = [names(named('let a=1', 'aaa')), names(named('let a=2', 'bbb'))];
    expect(after['Home.js']).not.toBe(before['Home.js']);
    for (const same of ['index.js', 'Home.css', 'react.js', 'scheduler.js']) expect(after[same]).toBe(before[same]);
  });

  it('names our files by their short name, libraries by their full one, and leaves workers alone', () => {
    const result = named('let a=1', 'aaa');
    const { 'react.js': react, 'scheduler.js': scheduler } = names(result);
    const text = (name: string) => [...result.files.values()].find(file => file.name.startsWith(name))!.text;
    expect(text('index-')).toBe(`import"./${react}";import("./Home.js");const m=["assets/Home.js","assets/Home.css"]`);
    expect(text('Home-')).toContain('new Worker("/assets/snow-worker00.js")');
    expect(text('react-')).toBe(`import"./${scheduler}"`);
    expect([...result.list.keys()].sort()).toEqual(['Home.css', 'Home.js', 'index.js']);
  });

  it('lists a library that many files need', () => {
    const users = ['a', 'b', 'c', 'd'].map(name => [`${name}-${name.repeat(8)}.js`, 'import"./icons-iconsaaa.js"']);
    const texts = new Map([['icons-iconsaaa.js', 'export{}'], ...users] as Array<[string, string]>);
    const short = new Map([...texts.keys()].map(file => [file, file.replace(/-.{8}/, '')]));
    expect(nameByText(texts, short, file => file.startsWith('icons')).list.has('icons.js')).toBe(true);
    texts.delete('d-dddddddd.js');
    short.delete('d-dddddddd.js');
    expect(nameByText(texts, short, file => file.startsWith('icons')).list.has('icons.js')).toBe(false);
  });

  it('lists libraries that need each other in a circle', () => {
    const texts = new Map([['a-aaaaaaaa.js', 'import"./b-bbbbbbbb.js"'], ['b-bbbbbbbb.js', 'import"./a-aaaaaaaa.js"']]);
    const result = nameByText(texts, new Map([['a-aaaaaaaa.js', 'a.js'], ['b-bbbbbbbb.js', 'b.js']]), () => true);
    expect([...result.list.keys()]).toEqual(['a.js', 'b.js']);
  });

  it('tells files with the same first part apart by what is in them, not by their order', () => {
    const chunk = (...moduleIds: string[]) => ({ type: 'chunk', moduleIds });
    const one = shortNames({ 'assets/Parts-11111111.js': chunk('/app/a.ts'), 'assets/Parts-22222222.js': chunk('/app/b.ts') }, '/app');
    const two = shortNames({ 'assets/Parts-44444444.js': chunk('/app/b.ts', '/app/c.ts'), 'assets/Parts-33333333.js': chunk('/app/a.ts') }, '/app');
    expect(one.get('Parts-11111111.js')).toBe(two.get('Parts-33333333.js'));
    expect(one.get('Parts-22222222.js')).toBe(two.get('Parts-44444444.js'));
    expect(new Set(one.values()).size).toBe(2);
  });

  it('leaves out what no code file imports', () => {
    expect(shortNames({
      'assets/snow.worker-11111111.js': { type: 'asset' },
      'assets/photo-11111111.png': { type: 'asset' },
      'sw.js': { type: 'chunk', moduleIds: ['/app/sw.ts'] },
    }, '/app').size).toBe(0);
  });
});

describe('the list in the page', () => {
  let w: CodeWindow;
  const supports = Object.getOwnPropertyDescriptor(HTMLScriptElement, 'supports');
  const browserKnows = (known: boolean) => Object.defineProperty(HTMLScriptElement, 'supports', { configurable: true, value: known ? (type: string) => type === 'importmap' : undefined });
  const result = named('let a=1', 'aaa');
  const { 'index.js': index, 'Home.js': home, 'Home.css': style, 'react.js': react } = names(result);
  const list = () => new Function('__codeNames', listScript(result.list, 'thelist0').replace(/<\/?script[^>]*>/g, ''))(w.__codeNames);
  const link = (id: string) => {
    const files = document.createDocumentFragment();
    files.append(Object.assign(document.createElement('link'), { id }));
    return files;
  };

  beforeEach(() => { w = {}; document.head.replaceChildren(); sessionStorage.clear(); localStorage.clear(); browserKnows(true); waitForNames(w); });
  afterEach(() => {
    if (supports) Object.defineProperty(HTMLScriptElement, 'supports', supports);
    else delete (HTMLScriptElement as { supports?: unknown }).supports;
  });

  it('holds every file back until the browser has the names', async () => {
    w.__queueCode!(link('early'));
    await Promise.resolve();
    expect(document.head.children).toHaveLength(0);
    list();
    expect(await w.__codeReady).toBe(true);
    const [map, early] = document.head.children;
    expect((map as HTMLScriptElement).type).toBe('importmap');
    expect(JSON.parse(map.textContent!)).toEqual({ imports: { '/assets/Home.js': `/assets/${home}`, '/assets/index.js': `/assets/${index}` } });
    expect(early.id).toBe('early');
    expect(w.__queueCode).toBeUndefined();
  });

  it('hands the early files to the queue of the first posts', async () => {
    const queued: string[] = [];
    w.__queueCode!(link('early'));
    w.__queueCode = files => queued.push((files.firstChild as HTMLElement).id);
    list();
    await w.__codeReady;
    expect(queued).toEqual(['early']);
    expect(document.head.querySelector('link')).toBeNull();
  });

  it('is worked out after the frame that is due, and also when none comes', async () => {
    const frames: FrameRequestCallback[] = [];
    vi.stubGlobal('requestAnimationFrame', (run: FrameRequestCallback) => frames.push(run));
    list();
    await new Promise(resolve => setTimeout(resolve, 20));
    expect(w.__codeUrl).toBeUndefined();
    frames[0](0);
    await new Promise(resolve => setTimeout(resolve, 20));
    expect(w.__codeUrl).toBeDefined();
    waitForNames(w = {});
    list();
    expect(await w.__codeReady).toBe(true);
    vi.unstubAllGlobals();
  });

  it('finds a file by either name', async () => {
    list();
    await w.__codeReady;
    for (const name of ['assets/Home.js', `assets/${home}`, 'Home.js']) expect(w.__codeUrl!(name)).toBe(`/assets/${home}`);
    expect(w.__codeUrl!('assets/Home.css')).toBe(`/assets/${style}`);
    expect(w.__codeUrl!(`assets/${react}`)).toBe(`/assets/${react}`);
  });

  it.each([
    ['is from before import maps', () => browserKnows(false)],
    ['failed to start twice', () => sessionStorage.setItem('entry-retry', `2:${Date.now()}`)],
    ['turned the list down', () => localStorage.setItem('riftn.codeByName', `${Date.now()}`)],
  ])('gives the files by their short address when the browser %s', async (_, before) => {
    before();
    w.__queueCode!(link('early'));
    list();
    expect(await w.__codeReady).toBe(false);
    expect(document.head.children).toHaveLength(0);
    for (const name of ['assets/Home.js', `assets/${home}`]) expect(w.__codeUrl!(name)).toBe('/assets/by-name/thelist0/Home.js');
    expect(w.__codeUrl!(`assets/${react}`)).toBe(`/assets/by-name/thelist0/${react}`);
    expect(w.__codeUrl!('assets/Home.css')).toBe(`/assets/${style}`);
  });

  it('starts over without the list when the browser turns it down', async () => {
    const reload = vi.fn();
    vi.stubGlobal('location', { reload });
    list();
    await w.__codeReady;
    document.head.querySelector('script')!.dispatchEvent(new Event('error'));
    vi.unstubAllGlobals();
    expect(reload).toHaveBeenCalledOnce();
    expect(Date.now() - Number(localStorage.getItem('riftn.codeByName'))).toBeLessThan(5_000);
  });

  it('uses the names again once a failed start is long ago', async () => {
    sessionStorage.setItem('entry-retry', `2:${Date.now() - 200_000}`);
    list();
    await w.__codeReady;
    expect(document.head.querySelector('script')).not.toBeNull();
  });
});
