import { expect, it } from 'vitest';
import { briefing, type Evidence } from './briefing';

const records: Evidence[] = [
  {feed:0,title:'Help with my profile',id:'one'},
  {feed:1,title:'Menu layout on mobile',id:'two'},
  {feed:2,title:'Captions for video',id:'three'},
  {feed:3,title:'web · abc1234  Cache video metadata'},
];

it('uses specialist focus and lets Atlas cover every available feed',()=>{
  for (const [desk,feed] of [0,1,3,2].entries()) expect(briefing(desk,'',records)[0].feed).toBe(feed);
  expect(briefing(4,'',records).map(r=>r.feed)).toEqual([1,2,3,0]);
});
it('keeps code evidence separate from shipping status',()=>{
  expect(briefing(2,'Has the cache shipped?',records)).toEqual([]);
  expect(briefing(3,'What shipped for video?',records)).toEqual([records[2]]);
  expect(briefing(1,'Any video commits?',records)).toEqual([records[3]]);
  expect(briefing(4,'What is queued?',records)).toEqual([records[1]]);
});
it('returns no evidence for an unknown subject or empty feed',()=>{
  expect(briefing(4,'watercolour',records)).toEqual([]);
  expect(briefing(0,'',[])).toEqual([]);
});
