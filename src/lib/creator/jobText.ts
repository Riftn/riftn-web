/** Code, links and status numbers: words for us, not for the person waiting on a picture. */
const TECHNICAL = /[{}<>[\]]|https?:|non-2xx|(?:status|code|http|upstream|error|\.ai)\W{0,3}[45]\d\d\b|\b(?:undefined|null|NaN)\b|^\s*(?:\w*Error\b|Failed to fetch|Load failed)/i;
/** "Video generation failed on fal.ai" is the supplier's name, which means nothing here. */
const SUPPLIER = /\s+(?:on|at|by|from)\s+(?:kie|fal|venice|replicate)(?:\.ai)?\b/gi;

/** The reason a creation failed in plain words, or null when there is nothing a person could use. */
export function jobErrorText(error: string | null | undefined, tokensUnit: string): string | null {
  const text = error?.trim();
  if (!text || TECHNICAL.test(text)) return null;
  return text.replace(SUPPLIER, '').replace(/\bDHB\b/g, tokensUnit);
}

/** "Rendering (41s)" without its count, for where a clock runs beside it. */
export function stageWithoutTime(stage: string): string {
  return stage.replace(/\s*\([^()\d]*\d+[^()\d]*\)\s*/, ' ').trim();
}
