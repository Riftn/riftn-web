/** Topics nobody should have to look up: what Riftn is called and what the assistant can do. */
const ALWAYS = /USED TO BE CALLED|WHAT YOU CAN AND CANNOT DO/;

/** Match complete, standalone questions only. Never infer account or transaction state. */
export function quickAnswer(input: string): string | null {
  const q = input.trim().toLowerCase().replace(/[?!.]+$/, '').trim().replace(/\s+/g, ' ');
  if (/^(hi|hello|hey|ping|test|are you (alive|dead|there|online|working))$/.test(q))
    return 'I’m here. What would you like to know?';
  // ChainSelector.tsx lists wallet networks. pay-chain.ts limits DHB payments further.
  if (/^(does (the |my |riftn |the riftn )?wallet (have polygon support|support polygon)|does riftn support polygon|is polygon supported( (on|in|by) (the )?(riftn|riftn wallet|wallet))?)$/.test(q))
    return 'Polygon isn’t listed in the Riftn wallet network selector. For DHB payments, Riftn checks Base first and BNB Chain where accepted.';
  if (/^(what|which) (chains|networks) (can i use for|support) dhb payments$/.test(q))
    return 'Riftn checks Base first, then BNB Chain if the recipient accepts it and your wallet supports it.';
  if (/^(what (is|was) riftn (built|made|coded|written) (in|with)|what (tech )?stack does riftn use|what (language|framework) does riftn use)$/.test(q))
    return 'Riftn uses TypeScript. The website uses React and Vite. The mobile app uses React Native and Expo.';
  if (/^(where (is|can i find) (the )?(riftn |your )?(source )?code|is riftn open source)$/.test(q))
    return 'The public client code is on GitHub. Web: https://github.com/Riftn/riftn-web\nMobile: https://github.com/Riftn/riftn-mobile';
  if (/^(what (is|was) dehub|is (riftn the same as dehub|dehub (now )?riftn)|what happened to dehub)$/.test(q))
    return 'DeHub changed its name to Riftn in November 2026. Your account, posts, messages and wallet stayed with you.';
  return null;
}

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
