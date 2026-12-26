import { describe, expect, it } from 'vitest';
import { judge, lasted, watch, works, type Look } from './outage';

const after = (looks: Look[], from = watch()) => looks.reduce((state, look, i) => judge(state, look, 1000 + i * 6000), from);
const good = { site: true, server: true, online: true }, noServer = { ...good, server: false }, nothing = { site: false, server: false, online: false };

describe('the HQ outage alarm', () => {
  it('waits for several failures in a row', () => {
    expect(after([noServer, noServer, noServer, noServer]).down).toEqual([]);
    expect(after([noServer, noServer, noServer, noServer, good, noServer]).down).toEqual([]);
    expect(after([noServer, noServer, noServer, noServer, noServer])).toMatchObject({ down: ['server'], since: 1000 });
  });
  it('never blames us for a visitor who is offline', () => {
    expect(after(Array(20).fill(nothing)).down).toEqual([]);
    expect(after(Array(5).fill({ ...nothing, online: true })).down).toEqual(['site', 'server']);
  });
  it('ends once things answer again', () => {
    const down = after(Array(5).fill(noServer));
    expect(judge(down, good, 40000).down).toEqual(['server']);
    expect(judge(judge(down, good, 40000), good, 46000)).toMatchObject({ down: [], since: 0 });
    expect(after([nothing, nothing], down).down).toEqual(['server']);
  });
  it('counts the time', () => {
    expect(lasted(127000)).toBe('2:07');
    expect(lasted(3727000)).toBe('1:02:07');
  });
});

describe('whether the server works', () => {
  it('needs its database too', async () => {
    const said = (body: unknown, status = 200) => works(new Response(JSON.stringify(body), { status }));
    expect(await said({ status: 'ok', database: true })).toBe(true);
    // A server from before it told us.
    expect(await said({ status: 'ok' })).toBe(true);
    expect(await said({ status: 'ok', database: false })).toBe(false);
    expect(await said({ database: true }, 503)).toBe(false);
  });
});
