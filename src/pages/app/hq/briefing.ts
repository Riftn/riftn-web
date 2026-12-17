export type Evidence = { title: string; details?: string; feed: number; id?: string };
const focus = [
  /request|report|support|feedback|account|profile/i,
  /screen|layout|menu|button|theme|interface|design|style|display|scroll|navigation|frontend|header/i,
  /backend|server|network|database|query|cache|api\b|auth|storage|upload|latency|sync/i,
  /clip|video|reel|shorts|stream|audio|music|caption|player|media|playback|editor/i,
  /./,
];
const filler = new Set(('what whats s did does is the a an can could you we me i are was were has have been there to for about with of in on our my ' +
  'show tell give update updates status any latest recently recent new changed changes happening going yet please how which work working team today ' +
  'echo mira kai juno atlas at and do it this that').split(' '));

const tokens = (line: string) => line.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];

export function briefing(desk: number, question: string, evidence: Evidence[]) {
  const words = tokens(question.slice(0, 1500)).slice(0, 64);
  const wanted = new Set<number>();
  const terms = new Set<string>();
  for (const word of words) {
    if (/^(shipped|completed|released)$/.test(word)) wanted.add(2);
    else if (/^(queue|queued|pending|shipping)$/.test(word)) wanted.add(1);
    else if (/^(requests?|open|reports?)$/.test(word)) wanted.add(0);
    else if (/^(github|commits?|git|code)$/.test(word)) wanted.add(3);
    else if (!filler.has(word)) terms.add(word);
  }
  const preferred = [0,1,3,2,4][desk];
  const matches = evidence.flatMap(item => {
    if (wanted.size && !wanted.has(item.feed)) return [];
    const text = item.title + ' ' + (item.details ?? '');
    const lower = text.toLowerCase();
    const hits = [...terms].filter(term => lower.includes(term));
    if (hits.length < Math.min(terms.size, 2)) return [];
    const score = hits.length * 10 + Number(focus[desk].test(text)) * 3 + Number(item.feed === preferred);
    return [{item,score}];
  });
  const sorted = matches.sort((a,b) => b.score-a.score).map(entry => entry.item);
  if (desk === 4 && !wanted.size && !terms.size) {
    return [1,2,3,0].flatMap(feed => sorted.filter(row => row.feed === feed).slice(0,1));
  }
  return sorted.slice(0,3);
}
