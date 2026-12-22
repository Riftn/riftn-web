import { expect, it } from 'vitest';
import { briefing, type Evidence } from './briefing';

const records: Evidence[] = [
  {feed:0,title:'Help with my profile',id:'one'},
  {feed:1,title:'Menu layout on mobile',id:'two'},
  {feed:2,title:'Captions for video',id:'three'},
  {feed:3,title:'Web · Testing · Cache video metadata',details:'web'},
];

it('uses specialist focus and lets Atlas cover every available feed',()=>{
  const mobile = {feed:3,title:'Mobile · Building · Bigger text',details:'mobile'}, tv = {feed:3,title:'TV · Merged · Close button',details:'tv'};
  const all = [...records,mobile,tv];
  expect([0,1,2,3].map(desk => briefing(desk,'What are you working on?',all)[0])).toEqual([records[0],records[3],mobile,tv]);
  expect(briefing(4,'',records).map(r=>r.feed)).toEqual([3,1,2,0]);
});
it('keeps code evidence separate from shipping status',()=>{
  expect(briefing(2,'Has the cache shipped?',records)).toEqual([]);
  expect(briefing(3,'What shipped for video?',records)).toEqual([records[2]]);
  expect(briefing(1,'Which video work is live now?',records)).toEqual([records[3]]);
  expect(briefing(4,'What is queued?',records)).toEqual([records[1]]);
});
it('returns no evidence for an unknown subject or empty feed',()=>{
  expect(briefing(4,'watercolour',records)).toEqual([]);
  expect(briefing(0,'',[])).toEqual([]);
});
