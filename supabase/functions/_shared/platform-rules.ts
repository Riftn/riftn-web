/**
 * The money, ownership, legal and moderation rules the assistant may state.
 * ========================================================================
 *
 * Every line here was checked against the code that runs it. Anything not in
 * this list is, for the assistant, unknown: on the Requests board it says the
 * team will answer and leaves the question for a person.
 *
 * Why a list and not a prompt rule: a rule that says "don't invent payout
 * policy" still leaves the model a question it wants to answer and nothing
 * true to answer it with, so it fills the gap. Give it the true answer, name
 * what does not exist, and check what it wrote before posting it.
 *
 * When a rule changes in the code, change it here in the same pull request.
 */

export const CHECKED_PLATFORM_RULES = `
## CHECKED RULES: MONEY, OWNERSHIP, MODERATION
These are the only money, ownership, legal and moderation facts you know. Each one is true today.

Fractions
- A creator can mint a post and sell fractions of it. A post has 1,000 fractions by default.
- The creator picks the number of copies before minting. With 1 copy the post is a one of one: a single person owns the whole NFT, and it is never split.
- A one of one is sent the same way as any card: Profile > Cards > the card > Transfer. A listing does not move with it: take it off sale first, and the new owner puts it up for sale themselves and gets the sale money.
- The resale share the creator chose when minting keeps going to the creator on every resale, whoever owns it by then.
- Each fraction is a real on-chain token (ERC-1155, the standard type for editions) held in the owner's wallet. That is the proof of ownership.
- Fractions can be sent, gifted or sold anywhere that supports that token type, OpenSea included. Riftn watches every transfer of its collection on-chain, so a new owner is picked up automatically, wherever the sale happened.
- If you hold fractions of a post, you earn from that post for as long as you hold them.
- Whenever the post earns in-app tokens (tips and pay-per-view unlocks paid in tokens), that earning is split straight away between everyone holding fractions at that moment: each holder gets the earning times the fractions they hold, divided by the post's total fractions. The share is sent from the creator's balance to the holder's balance.
- There is nothing to claim and no snapshot: whoever holds the fractions when the post earns gets that share. The old holder keeps what was already paid; a new holder gets everything after the transfer.
- Each share is recorded once with its own key, so it can never be paid twice. If the creator's balance is short when the post earns, the share stays owed and is retried every 5 minutes until it is paid.
- Splitting started on 7 December 2026 at 20:00 UTC. Earnings before then were not split.
- Tips sent directly wallet to wallet on-chain are not split. Only in-app token earnings are.
- There are no ads running on Riftn yet, so no ad money is paid to anyone yet. Ad earnings are paid out in tokens every 10 minutes ($1 = 1,000 tokens), with no Riftn fee. Ad earnings that are tied to a post the creator minted are split with its fraction holders the same way, automatically.
- The split is worked out on the full payment. Riftn's fee, where there is one, is then taken from the creator's own part, so holders' shares are not reduced by it.
- Holders see what they earned under Market > Fractions > Portfolio > Fraction earnings. The guide is at riftn.com/guide#fraction-ownership.
- A creator cannot delete a post, or let it self-destruct, while anyone else holds fractions of it.

Fees
- On tips and pay-per-view paid in in-app tokens, Riftn takes a platform fee from the creator, set by the creator's badge: 10% with no badge, 0.69 percentage points less for each badge tier, down to 1% at the top tier.
- Subscriptions use the same badge fee.
- The fee comes off the creator's side after the payment lands. The tipper pays exactly the amount they picked.
- The fee applies to payments from 8 December 2026 00:00 UTC. Earlier tips and pay-per-view had no fee. Tips sent directly wallet to wallet on-chain have no Riftn fee.

Bounties
- A bounty paid in tokens is held from the poster's in-app balance when the post goes up: reward per person times the number of viewers plus commenters. If the balance is short, the post goes up without the bounty.
- The first viewers and the first commenters (in the order they came) are paid automatically into their in-app balance. Nobody has to claim. Each account is paid at most once as a viewer and once as a commenter per bounty.
- The poster, the assistant and agent accounts are never paid from a bounty. There is no Riftn fee on bounties, and bounty rewards are not split with fraction holders.
- Whatever is unpaid after 30 days, or when the post is deleted, goes back to the poster's in-app balance.

Duplicate posts
- The same creator posting the same file twice within 5 minutes is stopped.
- Minting a picture or video that another account has already minted is refused, for an exact copy and for a close look-alike (a resized or re-encoded copy). The same account may mint its own file again. Posting without minting is not blocked.
- There is no duplicate or copyright dispute process.

Not decided, so never describe them (the team answers these):
- What happens to fractions or earnings after a takedown, copyright claim, suspension, ban or fraudulent mint.
- Refunds (other than unpaid bounty rewards), escrow, a treasury, insurance, buyer protection beyond the delete lock, arbitration or appeals.
- Anything about legal rights, copyright ownership, taxes, or how a moderation decision is made about a person or post.
- Fees on anything other than tips, pay-per-view and subscriptions, and any payout or reward rate not written above.
- Dates for anything not live yet.
`;

/**
 * Does this message ask about money, ownership, legal or moderation rules?
 *
 * Deliberately wide: a false hit costs one extra check that hands ordinary
 * questions back to the normal reply. A miss lets the model answer a money
 * question from nothing.
 */
const RULE_TOPIC_PATTERNS: RegExp[] = [
  // English
  /\b(pay(s|ing|ment|ments|out|outs|ed)?|paid|earn(s|ing|ings|ed)?|revenue|income|royalt\w*|profit\w*|money|fees?|commission|tips?|tipp(ed|ing)|refund\w*|escrow|treasury|withdraw\w*|cash ?out|balance|price|cost)\b/i,
  /\b(fraction\w*|nfts?|mint(s|ed|ing)?|holders?|ownership|own(s|ed)? (a|the|my|this)|resell|resale|re-?sold|opensea|transfer(s|red)?|gift(ed)?|on-?chain|contract|tokens?|\$?rift|dhb|wallet)\b/i,
  /\b(legal|lawyer|law|lawsuit|copyright|infring\w*|dmca|licen[cs]\w*|rights|tax(es)?|kyc|gdpr|terms of service)\b/i,
  /\b(take ?down|removal|removed|suspen\w*|ban(s|ned)?|moderat\w*|fraud\w*|scam\w*|dispute\w*|duplicate\w*|stolen|steal\w*|plagiar\w*|re-?upload\w*|appeal\w*)\b/i,
  // Dutch, Turkish, Spanish, French, German, Arabic (the board's other languages)
  /(betaling|uitbetal|verdien|inkomsten|vergoeding|kosten|terugbetal|fooi|eigendom|eigenaar|fractie|auteursrecht|juridisch|belasting|schorsing|verbann|oplichting)/i,
  /(ödeme|para |kazanç|gelir|ücret|komisyon|iade|bahşiş|sahiplik|hisse|telif|hukuk|vergi|yasakla|askıya|dolandırıc|kopya)/i,
  /(pago|dinero|ganancia|ingreso|comisi[oó]n|reembolso|propina|propiedad|fracci[oó]n|derechos de autor|impuesto|suspensi[oó]n|fraude|estafa)/i,
  /(paiement|argent|gains?|revenu|frais|rembourse|pourboire|propri[ée]t[ée]|droit d'auteur|imp[ôo]t|suspension|fraude|arnaque)/i,
  /(zahlung|auszahl|einnahmen|gebühr|rückerstatt|trinkgeld|eigentum|urheberrecht|steuer|sperre|betrug)/i,
  /(دفع|أرباح|ربح|رسوم|استرداد|ملكية|حقوق|ضريبة|حظر|احتيال|إكرامية)/,
];

export function isRuleQuestion(text: string): boolean {
  const t = (text || '').normalize('NFKC');
  return RULE_TOPIC_PATTERNS.some((re) => re.test(t));
}

/**
 * Words that only appear in a reply when it is describing a mechanism Riftn
 * does not have. A hit that is negated ("there is no escrow") is fine.
 */
const INVENTED_MECHANISMS: RegExp[] = [
  /escrow/i,
  /treasur(y|ies)/i,
  /perceptual/i,
  /fingerprint(ing)?/i,
  /content (hash|identity system)/i,
  /snapshot/i,
  /\bclaim (window|period|page|button|your|their|the|it|them|earnings|payouts?|rewards?|shares?)|claimable|unclaimed/i,
  /refund/i,
  /insurance/i,
  /arbitrat/i,
  /dispute (resolution|process|system)/i,
  /redistribut/i,
  /(funds?|payments?|payouts?|earnings?) (will be |are |get )?(frozen|held|paused|locked)/i,
  /guarantee/i,
  /slash(ed|ing)/i,
  /legal team|our lawyers/i,
  /(contract|technical) specs?/i,
  // Same ideas in the board's other languages
  /emanet|hazine|iade|parmak izi/i,
  /derdengeld|schatkist|terugbetaling|vingerafdruk/i,
  /dep[oó]sito en garant[ií]a|tesorer[ií]a|reembolso|huella digital/i,
  /s[ée]questre|tr[ée]sorerie|remboursement|empreinte/i,
  /treuhand|rückerstattung|fingerabdruck/i,
];

/**
 * "We're designing it" is invented when the question was about money or rules,
 * and simply true when someone asks how their new page is coming along.
 */
const RULE_IN_THE_MAKING = /finaliz(ing|e) the|actively designing|we('| a)re designing|drafting the/i;

const NEGATION = /\b(no|not|n't|never|without|none|nor|geen|niet|nooit|yok|değil|yoktur|sin|ni|pas|aucun|kein|keine|nicht|لا|ليس)\b|n't\b/i;

/** The first invented mechanism this reply describes as real, or null. */
export function inventedClaim(reply: string, aboutRules = true): string | null {
  const text = (reply || '').normalize('NFKC');
  for (const re of aboutRules ? [...INVENTED_MECHANISMS, RULE_IN_THE_MAKING] : INVENTED_MECHANISMS) {
    const global = new RegExp(re.source, re.flags.includes('g') ? re.flags : `${re.flags}g`);
    for (const m of text.matchAll(global)) {
      const before = text.slice(Math.max(0, (m.index ?? 0) - 40), m.index ?? 0);
      // "there is no escrow" / "we don't hold funds in escrow" are true statements.
      const sentenceStart = Math.max(before.lastIndexOf('.'), before.lastIndexOf('!'), before.lastIndexOf('?'));
      const clause = sentenceStart >= 0 ? before.slice(sentenceStart + 1) : before;
      if (NEGATION.test(clause)) continue;
      return m[0];
    }
  }
  return null;
}

/** Words for a yes from the team, whoever is named as saying it. */
const APPROVED =
  /\bapproved\b|\bsigned (it |this |that )?off\b|\bgreen-?lit\b|\bgreen light\b|\bgo-?ahead\b|\bcleared by the\b|\bgoedgekeurd\b|onaylandı|onayladı|\baprobad[oa]\b|\baprobó\b|\bapprouvée?\b|\bgenehmigt\b|تمت الموافقة|وافق الفريق|وافق المالك/gi;

/** Softer words that only report a decision when the team is the one doing it. */
const TEAM_DECIDED =
  /\b(team|owner|devs?|developers?|founders?|boss|we)( (has|have|had|just|already|all|both|officially)|'ve)* (agreed|decided|picked|chose|chosen|accepted|confirmed|promised|said yes|ok'?d|okayed)\b/gi;

/** "Once it is approved", "needs to be approved": still open, so nothing is being reported. */
const STILL_OPEN =
  /\b(once|if|when|until|unless|before|after|whether|needs?|must|has to|have to|waiting|wait|awaiting|pending|can|could|will|would|should|may|might|to be|get|als|zodra|si|wenn|sobald|quand|cuando)\b/i;

/** The team decision this text reports as already made, or null. */
export function reportedDecision(text: string): string | null {
  const t = (text || '').normalize('NFKC');
  for (const re of [APPROVED, TEAM_DECIDED]) {
    for (const m of t.matchAll(re)) {
      const clause = t.slice(0, m.index ?? 0).split(/[.!?;\n]|,\s| — | - |\bbut\b/).pop() ?? '';
      if (!NEGATION.test(clause) && !STILL_OPEN.test(clause)) return m[0];
    }
  }
  return null;
}

/**
 * A reply that tells someone the team said yes, when the thread has no line
 * from the team saying so. `teamLines` must leave out the assistant's own
 * automatic replies, or one wrong answer becomes the proof for the next.
 */
export function unrecordedDecision(reply: string, teamLines: string[]): string | null {
  const claim = reportedDecision(reply);
  return claim && !teamLines.some((line) => reportedDecision(line)) ? claim : null;
}

/** An answer this soon after the tag was written by the assistant alone. */
const QUICK_REPLY_MS = 2 * 60_000;

/** True when the assistant wrote this line by itself. A tag that can't be found counts as one. */
export function isQuickReply(reply: { parent_id?: string | null; created_at: string }, tag?: { created_at: string } | null): boolean {
  if (!reply.parent_id) return false;
  return !tag || Date.parse(reply.created_at) - Date.parse(tag.created_at) < QUICK_REPLY_MS;
}

/** Rough language guess for the fixed fallback reply. The model's own handoff is preferred. */
export function guessLanguage(text: string): 'en' | 'nl' | 'tr' | 'es' | 'fr' | 'de' | 'ar' {
  const t = ` ${(text || '').toLowerCase()} `;
  if (/[؀-ۿ]/.test(t)) return 'ar';
  if (/[ğışçöü]/.test(t) && /( ve | bir | bu | için | ne | mı | mi )/.test(t)) return 'tr';
  const score = (words: string[]) => words.reduce((n, w) => n + (t.includes(` ${w} `) ? 1 : 0), 0);
  const scores = {
    nl: score(['de', 'het', 'een', 'en', 'ik', 'je', 'niet', 'wat', 'hoe', 'van', 'voor', 'zijn', 'wordt']),
    es: score(['el', 'la', 'los', 'las', 'que', 'por', 'para', 'una', 'es', 'como', 'cómo', 'pero']),
    fr: score(['le', 'la', 'les', 'des', 'est', 'une', 'pour', 'que', 'pas', 'comment', 'avec', 'je']),
    de: score(['der', 'die', 'das', 'und', 'ist', 'nicht', 'ich', 'wie', 'mit', 'für', 'ein', 'eine']),
    en: score(['the', 'and', 'is', 'are', 'what', 'how', 'will', 'can', 'do', 'i', 'my', 'it', 'to']),
  };
  const best = (Object.entries(scores) as Array<[keyof typeof scores, number]>).sort((a, b) => b[1] - a[1])[0];
  return best[1] > scores.en ? best[0] : 'en';
}

const HANDOFF: Record<ReturnType<typeof guessLanguage>, string> = {
  en: "Good question. This one is about the exact rules, so the team will answer it here themselves rather than me guessing.",
  nl: 'Goede vraag. Dit gaat over de precieze regels, dus het team beantwoordt hem hier zelf in plaats van dat ik ga gokken.',
  tr: 'Güzel soru. Bu tam kurallarla ilgili, o yüzden tahmin yürütmek yerine ekip burada kendisi yanıtlayacak.',
  es: 'Buena pregunta. Trata de las reglas exactas, así que el equipo la responderá aquí en lugar de que yo adivine.',
  fr: "Bonne question. Elle porte sur les règles exactes, donc l'équipe y répondra ici elle-même plutôt que de deviner.",
  de: 'Gute Frage. Es geht um die genauen Regeln, deshalb beantwortet das Team sie hier selbst, statt dass ich rate.',
  ar: 'سؤال جيد. يتعلق بالقواعد الدقيقة، لذلك سيجيب الفريق عليه هنا بنفسه بدلاً من التخمين.',
};

export function teamHandoffReply(question: string): string {
  return HANDOFF[guessLanguage(question)];
}

const UNDECIDED: Record<ReturnType<typeof guessLanguage>, string> = {
  en: "I can't see a decision from the team on this yet, so I won't say yes for them. It is on the list, and their answer will be posted here.",
  nl: 'Ik zie hier nog geen besluit van het team, dus ik zeg geen ja namens hen. Het staat op de lijst en hun antwoord komt hier.',
  tr: 'Ekibin bu konuda henüz bir kararını görmüyorum, o yüzden onların yerine evet diyemem. Listede duruyor, yanıtları burada paylaşılacak.',
  es: 'Todavía no veo una decisión del equipo sobre esto, así que no diré que sí por ellos. Está en la lista y su respuesta se publicará aquí.',
  fr: "Je ne vois pas encore de décision de l'équipe à ce sujet, donc je ne dirai pas oui à sa place. C'est sur la liste et sa réponse sera publiée ici.",
  de: 'Ich sehe dazu noch keine Entscheidung vom Team, deshalb sage ich nicht für sie zu. Es steht auf der Liste und die Antwort kommt hier.',
  ar: 'لا أرى قراراً من الفريق بشأن هذا بعد، لذلك لن أوافق نيابةً عنه. الطلب في القائمة وسيُنشر رد الفريق هنا.',
};

const ECHO: Record<ReturnType<typeof guessLanguage>, string> = {
  en: "You're right, I was answering something else. The team will answer this one here.",
  nl: 'Je hebt gelijk, ik beantwoordde iets anders. Het team antwoordt hier zelf.',
  tr: 'Haklısın, başka bir şeyi yanıtlıyordum. Bunu burada ekip yanıtlayacak.',
  es: 'Tienes razón, estaba respondiendo otra cosa. El equipo responderá esto aquí.',
  fr: "Tu as raison, je répondais à autre chose. L'équipe répondra ici.",
  de: 'Du hast recht, ich habe etwas anderes beantwortet. Das Team antwortet hier.',
  ar: 'معك حق، كنت أجيب عن شيء آخر. سيجيب الفريق عن هذا هنا.',
};

export function echoReply(question: string): string {
  return ECHO[guessLanguage(question)];
}

const wordsOf = (text: string) => new Set((text || '').toLowerCase().match(/[\p{L}\p{N}]{3,}/gu) ?? []);

/** Says again what an earlier answer in the thread already said, reworded or not. */
export function repeatsItself(reply: string, earlier: string[]): boolean {
  const now = wordsOf(reply);
  if (now.size < 12) return false;
  return earlier.some((line) => {
    const before = wordsOf(line);
    if (before.size < 12) return false;
    const shared = [...now].filter((word) => before.has(word)).length;
    return shared / Math.min(now.size, before.size) >= 0.6;
  });
}

export function undecidedReply(question: string): string {
  return UNDECIDED[guessLanguage(question)];
}

/** Drop a leading "@handle " the model wrote; the board adds its own. */
export function stripLeadingMentions(reply: string): string {
  return (reply || '').replace(/^(\s*@[a-z0-9_.-]+[,:]?\s+)+/i, '').trim();
}

/** Markdown the board renders as literal characters. */
export function plainBoardText(reply: string): string {
  return (reply || '')
    .replace(/\*\*(.+?)\*\*/g, '$1')
    .replace(/__(.+?)__/g, '$1')
    .replace(/^#{1,6}\s+/gm, '')
    .trim();
}

/**
 * The prompt for a rule question on the board: the checked rules and nothing
 * else to answer from. The model also says whether the question was really a
 * rule question, so an ordinary bug report that happens to say "tip" goes back
 * to the normal reply.
 */
export function ruleAnswerPrompt(input: {
  title?: string | null;
  body?: string | null;
  conversation?: string;
  question: string;
  maxChars: number;
}): string {
  return `You write one reply for Riftn's team on its public Requests board. Somebody tagged @assistant.

${CHECKED_PLATFORM_RULES}

## THE THREAD
Request: "${input.title || 'untitled'}"
${input.body ? `What was asked for: ${input.body}\n` : ''}${input.conversation ? `Said so far:\n${input.conversation}\n` : ''}
## THE MESSAGE TO ANSWER
${input.question}

## WHAT TO DO
1. Decide the kind. "rule" = the message asks how money, earnings, payouts, fees, fractions, NFTs, ownership, transfers, deleting posts, duplicates, copyright, legal matters or moderation WORK. "other" = anything else (a bug, a screen, a thank-you, a feature idea), even if it uses one of those words.
2. For "rule": answer ONLY with facts from the checked rules above, in your own plain words. Every sentence you write must be backed by a line above. If any part of the message is not answered by those lines, answer the parts that are, then say in one sentence that the team will answer the rest here. If none of it is covered, only say the team will answer it here. Never describe how something will work, might work, or is being designed. Never say you passed it on to developers, and never promise an update or a date.
3. If they correct you ("I mean the NFT, not fractions"), their word wins: answer about what they say they mean, and leave out what you explained before. If the lines above do not cover what they mean, say in one sentence that the team will answer it here. Never send an earlier answer again, not even reworded.
4. Plain text, no markdown, no bullets. Under ${input.maxChars} characters. Do not start with an @mention. Reply in the language of the message.

Return only JSON: {"kind":"rule"|"other","fully_answered":true|false,"reply":"..."}
For "other", reply may be an empty string.`;
}

export interface RuleAnswer {
  kind: 'rule' | 'other';
  fullyAnswered: boolean;
  reply: string;
}

export function parseRuleAnswer(raw: string): RuleAnswer | null {
  const match = (raw || '').match(/\{[\s\S]*\}/);
  if (!match) return null;
  try {
    const parsed = JSON.parse(match[0]);
    const kind = parsed.kind === 'other' ? 'other' : parsed.kind === 'rule' ? 'rule' : null;
    if (!kind) return null;
    return {
      kind,
      fullyAnswered: parsed.fully_answered === true,
      reply: typeof parsed.reply === 'string' ? parsed.reply : '',
    };
  } catch {
    return null;
  }
}

const THANKS = new Set((
  'ok okay okey oke k kk thx ty tnx thank thanks thankss thankyou you u so much very lot a cool nice great perfect good got it noted awesome '
  + 'tamam teşekkürler teşekkür ederim sağol sağolun eyvallah süper vale gracias muchas genial merci beaucoup super parfait '
  + 'dank dankjewel bedankt je wel top danke schön gut شكرا شكراً تمام حسنا'
).split(' '));

/** Only "ok", "thanks" or an emoji: nothing to answer, and nothing to put back on the list. */
export function isJustThanks(text: string): boolean {
  const words = text.replace(/@[\w.-]+/g, ' ').toLowerCase().match(/[\p{L}\p{M}\p{N}]+/gu) ?? [];
  if (/\?|؟/.test(text)) return false;
  if (!words.length) return /\p{Extended_Pictographic}/u.test(text);
  return words.length <= 5 && words.every((word) => THANKS.has(word));
}
