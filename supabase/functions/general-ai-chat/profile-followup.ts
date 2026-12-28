// Only resolve narrow read-only questions to one explicitly mentioned account.
export function previousProfile(query: string, turns: readonly { role: string; content: unknown }[]) {
  if (!/^(?:and |what about |show me )?(?:their|his|her)\s+(?:posts?|profile|followers|videos?|uploads?|badges|bio|content)[?!. ]*$/i.test(query.trim())) return null;
  const previous = turns.filter(t => t.role === 'user').at(-2)?.content;
  if (typeof previous !== 'string' || previous.split('@').length !== 2) return null;
  return previous.match(/(?:^|\s)@(\w[\w.-]{0,29})(?=$|[\s!?,:;])/)?.[1].replace(/\.+$/, '') ?? null;
}
