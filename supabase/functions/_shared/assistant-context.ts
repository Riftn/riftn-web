type Memory = { content: string; memory_type: string; updated_at: string; importance: number };

export function selectMemories(rows: Memory[], question: string) {
  const terms = (s: string) => new Set(s.toLowerCase().match(/[\p{L}\p{N}_]{3,}/gu) ?? []);
  const words = terms(question);
  return rows.map((row, i) => {
    const hits = [...terms(row.content)].filter(term => words.has(term)).length;
    return { row, score: hits * 10 + row.importance + (row.memory_type === 'preference' ? 2 : 0) - i / 20 };
  }).sort((a, b) => b.score - a.score).slice(0, 12)
    .map(({ row }) => ({ type: row.memory_type, date: row.updated_at, note: row.content.slice(0, 500) }));
}

export function rememberCard(cards: Set<string>, result: unknown) {
  if (!result || typeof result !== 'object' || 'error' in result) return;
  const data = result as Record<string, unknown>;
  if (data.ok === false || data.success === false || data.private === true) return;
  for (const url of [data.confirmUrl, data.actionUrl, data.reviewUrl]) {
    if (typeof url === 'string' && /^https:\/\/riftn\.com\/(?:app\/)?assistant\?(?:action|requestDraft)=[a-f0-9]{24}$/i.test(url)) cards.add(url);
  }
}

export function missingCards(cards: Set<string>, text: string) {
  return [...cards].filter(url => !text.includes(url))
    .map(url => '\n\n[Review and confirm](' + url + ')').join('');
}
