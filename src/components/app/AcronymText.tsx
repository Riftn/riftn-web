import { useRef, useState, type ReactNode } from 'react';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';

const definitions = new Map<string, string>(Object.entries({
  AFAIK: 'As far as I know',
  AFK: 'Away from keyboard',
  AMA: 'Ask me anything',
  ASAP: 'As soon as possible',
  AITA: 'Am I the asshole?',
  BFF: 'Best friends forever',
  BRB: 'Be right back',
  BRT: 'Be right there',
  BTS: 'Behind the scenes',
  BTW: 'By the way',
  CMV: 'Change my view',
  DAE: 'Does anyone else?',
  DM: 'Direct message',
  DYK: 'Did you know?',
  ELI5: 'Explain like I’m five. A request for a simple explanation.',
  ETA: 'Estimated time of arrival. In an edited post, it can also mean “edited to add.”',
  FBF: 'Flashback Friday',
  FOMO: 'Fear of missing out',
  FR: 'For real',
  FTW: 'For the win',
  FWIW: 'For what it’s worth',
  FYI: 'For your information',
  GG: 'Good game',
  GOAT: 'Greatest of all time',
  GGS: 'Good games',
  GTG: 'Got to go',
  HBU: 'How about you?',
  HIFW: 'How I feel when',
  'H/T': 'Hat tip. A way to credit a source.',
  ICYMI: 'In case you missed it. Used to share a recap or bring something back to your attention.',
  IDC: 'I don’t care',
  IDK: 'I don’t know',
  IIRC: 'If I recall correctly',
  IKR: 'I know, right?',
  ILY: 'I love you',
  IMHO: 'In my humble opinion',
  IMO: 'In my opinion',
  IRL: 'In real life',
  ISTG: 'I swear to God',
  IYKYK: 'If you know, you know. Used for an inside joke or a shared experience.',
  JK: 'Just kidding',
  JOMO: 'Joy of missing out',
  LMAO: 'Laughing my ass off',
  LMFAO: 'Laughing my fucking ass off',
  LMK: 'Let me know',
  LOL: 'Laughing out loud',
  MFW: 'My face when',
  'N/A': 'Not applicable or not available',
  NBD: 'No big deal',
  NGL: 'Not gonna lie',
  NVM: 'Never mind',
  NSFL: 'Not safe for life. A warning for especially disturbing content.',
  NSFW: 'Not safe for work. A warning for content you may want to open in private.',
  OC: 'Original content. In fandom, it can also mean “original character.”',
  OFC: 'Of course',
  OMW: 'On my way',
  OMG: 'Oh my God',
  OOTD: 'Outfit of the day',
  OP: 'Original poster or original post. In gaming, it can mean “overpowered.”',
  OTP: 'One true pairing in fandom, or one-time password in account security.',
  PSA: 'Public service announcement',
  POV: 'Point of view',
  PPV: 'Pay-per-view',
  QOTD: 'Question of the day',
  RN: 'Right now',
  ROFL: 'Rolling on the floor laughing',
  RSVP: 'Please respond. From the French “répondez s’il vous plaît.”',
  SFW: 'Safe for work',
  SMH: 'Shaking my head',
  'S/O': 'Shout-out',
  TBH: 'To be honest',
  TBF: 'To be fair',
  TBT: 'Throwback Thursday',
  TFW: 'That feeling when',
  TGIF: 'Thank God it’s Friday',
  TIL: 'Today I learned',
  'TL;DR': 'Too long; didn’t read. Often introduces a short summary.',
  TMI: 'Too much information',
  TTYL: 'Talk to you later',
  TY: 'Thank you',
  UGC: 'User-generated content',
  WDYT: 'What do you think?',
  WFH: 'Working from home',
  WIP: 'Work in progress',
  WTF: 'What the fuck?',
  WYD: 'What are you doing?',
  YMMV: 'Your mileage may vary. Your experience may differ.',
  YOLO: 'You only live once',
  YW: 'You’re welcome',
}));

// Lowercase spellings where the token is unlikely to be an ordinary word.
const casualSpellings = new Set([
  'afk', 'brb', 'btw', 'fwiw', 'fyi', 'icymi', 'idk', 'iirc', 'ikr', 'ily',
  'imho', 'imo', 'irl', 'istg', 'iykyk', 'lmao', 'lmfao', 'lmk', 'lol', 'ngl',
  'nsfl', 'nsfw', 'nvm', 'omg', 'omw', 'rofl', 'smh', 'tbh', 'tfw', 'til',
  'tl;dr', 'tldr', 'ttyl', 'wtf', 'wyd', 'yolo',
]);

function Acronym({ term, definition }: { term: string; definition: string }) {
  const trigger = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);

  return (
    <Tooltip open={open} onOpenChange={setOpen}>
      <TooltipTrigger asChild>
        <button
          ref={trigger}
          type="button"
          className="inline cursor-help appearance-none border-0 bg-transparent p-0 text-inherit [font:inherit] underline decoration-dotted underline-offset-2 focus-visible:outline focus-visible:outline-1 focus-visible:outline-offset-2"
          data-no-navigate="true"
          onPointerDown={(event) => {
            event.stopPropagation();
            // Touch should toggle the definition on click, without a focus or
            // pointer-down event changing its state first.
            if (event.pointerType === 'touch') event.preventDefault();
          }}
          onMouseDown={(event) => event.stopPropagation()}
          onClick={(event) => {
            event.preventDefault();
            event.stopPropagation();
            setOpen(!open);
          }}
        >
          {term}
        </button>
      </TooltipTrigger>
      <TooltipContent
        className="z-[150] max-w-[min(18rem,calc(100vw-2rem))] whitespace-normal"
        collisionPadding={12}
        onPointerDownOutside={(event) => {
          if (event.target === trigger.current) event.preventDefault();
        }}
      >
        {definition}
      </TooltipContent>
    </Tooltip>
  );
}

const acronymPattern = new RegExp(
  String.raw`(?<![\p{L}\p{N}_@#$])(?:${[...definitions.keys(), 'TLDR'].join('|')})(?![\p{L}\p{N}_@])`,
  'giu',
);

export function expandAcronyms(parts: readonly ReactNode[]): ReactNode[] {
  return parts.flatMap((part, partIndex) => {
    if (typeof part !== 'string') return [part];

    const output: ReactNode[] = [];
    let last = 0;
    for (const match of part.matchAll(acronymPattern)) {
      const term = match[0];
      const upper = term.toUpperCase();
      if (term !== upper && !casualSpellings.has(term.toLowerCase())) continue;

      const definition = definitions.get(upper === 'TLDR' ? 'TL;DR' : upper);
      if (!definition) continue;

      output.push(part.slice(last, match.index));
      output.push(<Acronym key={`acronym-${partIndex}-${match.index}`} term={term} definition={definition} />);
      last = match.index + term.length;
    }
    if (last === 0) return [part];
    output.push(part.slice(last));
    return output;
  });
}
