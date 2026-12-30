/**
 * Words as NFT art: an NFT made from text alone still needs a picture for
 * wallets and markets, so the words are drawn on a plain square card. The
 * Create screen shows the same card (TEXT_ART_STYLE) before it is made.
 */

export const TEXT_ART_SIZE = 1080;
const PAD = 96;
const BG = '#0b0b0c';
const INK = '#ffffff';
const FONT = 'Manrope, system-ui, -apple-system, Segoe UI, sans-serif';

/** Lines that fit `width` at the current font, keeping the writer's own line breaks. */
function wrap(ctx: CanvasRenderingContext2D, text: string, width: number): string[] {
  const out: string[] = [];
  for (const para of text.split(/\r?\n/)) {
    const words = para.split(/\s+/).filter(Boolean);
    if (!words.length) { out.push(''); continue; }
    let line = '';
    for (const word of words) {
      const next = line ? `${line} ${word}` : word;
      if (ctx.measureText(next).width <= width || !line) {
        // A single word wider than the card is cut by characters.
        if (!line && ctx.measureText(word).width > width) {
          let part = '';
          for (const ch of word) {
            if (ctx.measureText(part + ch).width > width && part) { out.push(part); part = ''; }
            part += ch;
          }
          line = part;
        } else line = next;
      } else {
        out.push(line);
        line = word;
      }
    }
    out.push(line);
  }
  return out;
}

/** Biggest font size (96 down to 32) whose wrapped lines fit the card. */
function layout(ctx: CanvasRenderingContext2D, text: string) {
  const width = TEXT_ART_SIZE - PAD * 2;
  for (let size = 96; size >= 32; size -= 4) {
    ctx.font = `700 ${size}px ${FONT}`;
    const lines = wrap(ctx, text, width);
    const lineHeight = Math.round(size * 1.25);
    if (lines.length * lineHeight <= TEXT_ART_SIZE - PAD * 2) return { size, lines, lineHeight };
  }
  ctx.font = `700 32px ${FONT}`;
  const lineHeight = 40;
  const max = Math.floor((TEXT_ART_SIZE - PAD * 2) / lineHeight);
  const lines = wrap(ctx, text, width);
  if (lines.length > max) {
    lines.length = max;
    lines[max - 1] = `${lines[max - 1].replace(/\s*\S*$/, '')}…`;
  }
  return { size: 32, lines, lineHeight };
}

/** The text drawn as a 1080 x 1080 PNG, ready to upload as the NFT's art. */
export async function renderTextArt(text: string): Promise<File> {
  try { await document.fonts?.load?.(`700 64px Manrope`); } catch { /* system font is fine */ }
  const canvas = document.createElement('canvas');
  canvas.width = TEXT_ART_SIZE;
  canvas.height = TEXT_ART_SIZE;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Could not draw the text');
  ctx.fillStyle = BG;
  ctx.fillRect(0, 0, TEXT_ART_SIZE, TEXT_ART_SIZE);
  const { lines, lineHeight } = layout(ctx, text.trim());
  ctx.fillStyle = INK;
  ctx.textBaseline = 'top';
  let y = (TEXT_ART_SIZE - lines.length * lineHeight) / 2;
  for (const line of lines) {
    ctx.fillText(line, PAD, y);
    y += lineHeight;
  }
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'));
  if (!blob) throw new Error('Could not draw the text');
  return new File([blob], 'nft-text.png', { type: 'image/png' });
}

/** The on-screen look of the same card, for the preview tile. */
export const TEXT_ART_STYLE = { background: BG, color: INK } as const;
