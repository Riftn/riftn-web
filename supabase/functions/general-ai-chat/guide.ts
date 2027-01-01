/** Topics nobody should have to look up: what Riftn is called and what the assistant can do. */
const ALWAYS = /USED TO BE CALLED|WHAT YOU CAN AND CANNOT DO/;

/**
 * The help texts by heading, so a short answer opens the one or two it needs.
 * `opening` is what the instructions carry in their place.
 */
export function splitGuide(knowledge: string): { opening: string; topics: Record<string, string> } {
  const topics: Record<string, string> = {};
  const always: string[] = [];
  for (const section of knowledge.split(/^(?=#{2,3} )/m).map((part) => part.trim()).filter(Boolean)) {
    const [heading, ...rest] = section.split('\n');
    if (!heading.startsWith('#') || ALWAYS.test(heading)) always.push(section);
    else if (rest.join('').trim()) topics[heading.replace(/^#+ /, '')] = section;
  }
  return {
    topics,
    opening: `${always.join('\n\n')}

## THE PRODUCT MAP AND THE CHECKED RULES
Riftn's own help texts, by topic: ${Object.keys(topics).join(' | ')}.
Open the ones you need with riftn_guide BEFORE you say anything about a page, a link, a feature, a fee, the token or a rule of Riftn. They are the product map and the CHECKED RULES these instructions speak of. What they don't say, you don't know.`,
  };
}
