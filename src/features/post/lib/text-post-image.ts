import { wrapTextParagraph } from '@/lib/editor/textParagraphWrap';

/** Return null when the draft cannot fit legibly on one image. */
export async function makeTextPostImage(text: string): Promise<File | null> {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 1080;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas unavailable');

  const paragraphs = text.trim().split(/\r\n?|\n/);
  const measure = (value: string) => ctx.measureText(value).width;
  for (const size of [72, 60, 48, 36, 28]) {
    ctx.font = `600 ${size}px system-ui, sans-serif`;
    const lines = paragraphs.flatMap(p => wrapTextParagraph(p, 920, measure, false).lines);
    const lineHeight = size * 1.35;
    if (lines.length * lineHeight > 920) continue;
    ctx.fillStyle = '#18181b';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = '#fafafa';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const top = (canvas.height - (lines.length - 1) * lineHeight) / 2;
    lines.forEach((line, index) => ctx.fillText(line, 540, top + index * lineHeight));
    const blob = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, 'image/png'));
    if (!blob) throw new Error('PNG export unavailable');
    return new File([blob], 'text-post.png', { type: 'image/png' });
  }
  return null;
}
