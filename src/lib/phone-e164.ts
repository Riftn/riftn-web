// "+961 71 123 456", "+44 (0)7911 123456" and "00961…" are how people type
// and autofill numbers; the server takes bare E.164 only. A number with no
// "+" or "00" is left as typed so it fails with the country-code hint.
export function toE164Phone(raw: string): string {
  const text = raw.replace(/\(\s*0\s*\)/g, '').trim();
  const digits = text.replace(/\D/g, '');
  if (text.startsWith('+')) return `+${digits}`;
  if (digits.startsWith('00')) return `+${digits.slice(2)}`;
  return text;
}
