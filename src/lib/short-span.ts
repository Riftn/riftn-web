import i18n from 'i18next';

type Unit = 'day' | 'hour' | 'minute' | 'second';
type Parts = Partial<Record<Unit, number>>;
type Options = {
  /** Keeps two digits in the last part ("4m 09s"), so a running countdown doesn't jump. */
  pad?: boolean;
  /** A little longer: "2 min" instead of "2m". */
  roomy?: boolean;
};

const UNITS: Unit[] = ['day', 'hour', 'minute', 'second'];
const LETTER: Record<Unit, string> = { day: 'd', hour: 'h', minute: 'm', second: 's' };
/** These languages use one letter for two units, or mix letters with cut words, in the shortest form. */
const NEEDS_ROOM = /^(de|gsw|tr|fa)\b/;
/** Their short names are the same word for two units, or cut in half: the plain letters read better. */
const PLAIN_LETTERS = /^(ha|ig|mi|so|yo)\b/;

/** "2d 4h", "3h 12m", "45s", with the units written the way the reader's language writes them. */
export function spanText(parts: Parts, { pad = false, roomy = false }: Options = {}): string {
  const language = (i18n.language || 'en').replace('_', '-');
  const given = UNITS.filter((unit) => parts[unit] != null);
  return given.map((unit, index) => {
    const value = parts[unit] as number;
    const digits = pad && index > 0 && index === given.length - 1 ? 2 : 1;
    const plain = `${String(value).padStart(digits, '0')}${LETTER[unit]}`;
    if (PLAIN_LETTERS.test(language)) return plain;
    try {
      return new Intl.NumberFormat(language, {
        style: 'unit', unit, unitDisplay: roomy || NEEDS_ROOM.test(language) ? 'short' : 'narrow', minimumIntegerDigits: digits,
      }).format(value);
    } catch {
      return plain;
    }
  }).join(' ');
}

/** One part only, the biggest that fits: "45s", "12m", "5h", "3d". */
export function shortestSpan(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  if (s < 60) return spanText({ second: s });
  if (s < 3600) return spanText({ minute: Math.floor(s / 60) });
  if (s < 86400) return spanText({ hour: Math.floor(s / 3600) });
  return spanText({ day: Math.floor(s / 86400) });
}
