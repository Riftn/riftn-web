import { describe, expect, it } from 'vitest';
import {
  CHECKED_PLATFORM_RULES,
  guessLanguage,
  inventedClaim,
  isJustThanks,
  isQuickReply,
  isRuleQuestion,
  parseRuleAnswer,
  plainBoardText,
  repeatsItself,
  stripLeadingMentions,
  teamHandoffReply,
  undecidedReply,
  unrecordedDecision,
} from '../../supabase/functions/_shared/platform-rules.ts';
import { DEHUB_PLATFORM_KNOWLEDGE } from '../../supabase/functions/_shared/dehub-platform-knowledge';

describe('checked platform rules', () => {
  it('states the rules the code enforces', () => {
    expect(CHECKED_PLATFORM_RULES).toContain('1,000 fractions');
    expect(CHECKED_PLATFORM_RULES).toContain('for as long as you hold them');
    expect(CHECKED_PLATFORM_RULES).toContain('no ads running on Riftn yet');
    expect(CHECKED_PLATFORM_RULES).toContain('cannot delete a post');
    expect(CHECKED_PLATFORM_RULES).toContain('10% with no badge');
    expect(CHECKED_PLATFORM_RULES).toContain('down to 1% at the top tier');
    expect(CHECKED_PLATFORM_RULES).not.toContain('0% of a tip');
    expect(CHECKED_PLATFORM_RULES).toContain('same file twice within 5 minutes');
  });

  it('reaches every assistant surface', () => {
    expect(DEHUB_PLATFORM_KNOWLEDGE).toContain(CHECKED_PLATFORM_RULES);
  });
});

describe('rule question detection', () => {
  it.each([
    'how will we combat the same content getting minted again, re-uploaded. is there a duplicate policy?',
    'What happens to units and accrued payments after removal, infringement, suspension or a fraudulent mint?',
    'Which holder receives accrued income before/after resale?',
    'Do you take a fee on tips?',
    'Krijg ik een deel van de inkomsten als ik een fractie heb?',
    'Fraksiyon sahibi olarak ödeme alıyor muyum?',
  ])('flags %s', (q) => {
    expect(isRuleQuestion(q)).toBe(true);
  });

  it.each(['thanks, works now on Android', 'the back button still goes home on iPhone', 'can the menu icon be bigger?'])(
    'leaves %s to the normal reply',
    (q) => {
      expect(isRuleQuestion(q)).toBe(false);
    },
  );
});

describe('invented mechanism check', () => {
  it.each([
    'Accrued payments will be paused and held in escrow until the dispute is resolved.',
    'Funds will be returned to the platform treasury.',
    'Fraudulent mints will be flagged by our content fingerprinting system (perceptual hashing).',
    'The dev team is finalizing the contract specs now.',
    'Holders can claim their earnings from the payout page.',
    'Yes, you will get a refund.',
  ])('catches: %s', (reply) => {
    expect(inventedClaim(reply)).not.toBeNull();
  });

  it.each([
    'There is no escrow and no treasury; the share is paid the moment the post earns.',
    "Nothing to claim. We don't use snapshots: whoever holds the fractions when the post earns gets the share.",
    'Riftn takes a 10% fee with no badge, less with a badge. The team will answer the rest here.',
  ])('allows true statements: %s', (reply) => {
    expect(inventedClaim(reply)).toBeNull();
  });
});

describe('reply tidy', () => {
  it('drops the @mention the model adds', () => {
    expect(stripLeadingMentions('@nickrookie @nickrookie Thanks!')).toBe('Thanks!');
  });

  it('removes bold markers the board shows as stars', () => {
    expect(plainBoardText('**Minting**: yes')).toBe('Minting: yes');
  });

  it('hands off in the asker’s language', () => {
    expect(guessLanguage('Krijg ik een deel van de inkomsten als ik een fractie heb en hoe werkt het?')).toBe('nl');
    expect(teamHandoffReply('what happens to my payout?')).toContain('team will answer');
  });

  it('reads the strict check result', () => {
    expect(parseRuleAnswer('```json\n{"kind":"rule","fully_answered":false,"reply":"x"}\n```')).toEqual({
      kind: 'rule',
      fullyAnswered: false,
      reply: 'x',
    });
    expect(parseRuleAnswer('nope')).toBeNull();
  });
});

describe('waiting for a design is not a money question', () => {
  const reply = "We're designing the Insights tab now, with the best posting times first.";

  it('lets the reply through on an ordinary request', () => {
    expect(isRuleQuestion('@assistant waiting for your designs')).toBe(false);
    expect(inventedClaim(reply, false)).toBeNull();
  });

  it('still stops it when the question was about the rules', () => {
    expect(inventedClaim(reply, true)).not.toBeNull();
    expect(inventedClaim('Your funds sit in escrow.', false)).not.toBeNull();
  });
});

describe('a yes from the team needs a line from the team', () => {
  const asked = "@usd Good idea. This changes how every live starts for everyone, so the team needs to OK it first. I've put it to them and I'll reply here with the answer.";

  it.each([
    'The team reviewed this and approved it — it is officially in the queue and being worked on now.',
    'Good news, the owner gave it the green light!',
    'The devs have agreed to this one.',
    'Yes, the core team signed off on it and development is already underway.',
    'Yes, it was reviewed and cleared by the core team.',
    "We've decided to go with option B.",
    'Het team heeft dit goedgekeurd.',
    'Ekip bunu onayladı.',
    'El equipo lo ha aprobado.',
  ])('stops "%s" when nobody wrote it', (reply) => {
    expect(unrecordedDecision(reply, [asked])).not.toBeNull();
  });

  it.each([
    'The team has not approved this yet.',
    'Once it is approved we will post it here.',
    'This needs to be approved by the team first.',
    'You picked C, noted for the team.',
    'Glad you like it!',
  ])('leaves "%s" alone', (reply) => {
    expect(unrecordedDecision(reply, [asked])).toBeNull();
  });

  it('lets it repeat a decision the team did write', () => {
    expect(unrecordedDecision('Yes, the team approved it.', ['@nickrookie Approved. Reset menu order will keep them visible.'])).toBeNull();
  });

  it('tells its own quick replies from what the team posted', () => {
    const at = (s: number) => ({ created_at: new Date(1_800_000_000_000 + s * 1000).toISOString() });
    expect(isQuickReply({ parent_id: 'tag', ...at(14) }, at(0))).toBe(true);
    expect(isQuickReply({ parent_id: 'tag', ...at(800) }, at(0))).toBe(false);
    expect(isQuickReply({ parent_id: null, ...at(0) })).toBe(false);
    expect(isQuickReply({ parent_id: 'gone', ...at(0) })).toBe(true);
  });

  it('has fallbacks that report no decision themselves', () => {
    for (const q of ['is it approved?', 'wat is de status van het verzoek en hoe', 'هل تمت الموافقة']) {
      expect(unrecordedDecision(undecidedReply(q), [])).toBeNull();
      expect(inventedClaim(undecidedReply(q))).toBeNull();
    }
  });

  it('notices the same answer coming back reworded', () => {
    const first = 'On Riftn, a minted post is owned through fractions. A post has 1,000 fractions by default, and each fraction is a real on-chain token held in the wallet of its owner.';
    const again = 'On Riftn, a minted post is owned through its fractions: 1,000 by default. Each fraction is a real token in the wallet of the owner, and that is the proof.';
    const other = 'With one copy the whole NFT belongs to a single person. Open your profile, go to Cards, tap it and press Transfer to send it to somebody else.';
    expect(repeatsItself(again, [first])).toBe(true);
    expect(repeatsItself(other, [first])).toBe(false);
    expect(repeatsItself('Glad it helps.', ['Glad it helps.'])).toBe(false);
  });
});

describe('a thank you', () => {
  it('needs no answer', () => {
    for (const text of ['@assistant ok', '@assistant thankss', '@assistant 👍', 'Teşekkürler @assistant', '@assistant thank you so much']) expect(isJustThanks(text)).toBe(true);
  });

  it('is not a question, a report or a bare tag', () => {
    for (const text of ['@assistant', '@assistant ok?', '@assistant yes', '@assistant ok but it still logs me out', '@assistant not good']) expect(isJustThanks(text)).toBe(false);
  });
});
