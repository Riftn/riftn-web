import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import qrcode from 'qrcode-generator';

export const commissionUrl = 'https://riftn.com/arcade/sec';
const publicFile = path => fileURLToPath(new URL('../public/' + path, import.meta.url));

// Reuse the metallic shield and white mark from Riftn's security artwork.
// The receipt, case search and visitor referral never enter the printed code.
export async function commissionArtwork() {
  const art = sharp(publicFile('og/docs-security.jpg'));
  const subject = await art.clone().extract({ left: 580, top: 0, width: 620, height: 630 }).png().toBuffer();
  const mark = await art.clone().extract({ left: 57, top: 51, width: 170, height: 60 }).png().toBuffer();
  const qr = qrcode(0, 'M');
  qr.addData(commissionUrl);
  qr.make();
  const qrSize = (qr.getModuleCount() + 8) * 4;
  const code = await sharp(Buffer.from(qr.createSvgTag(4, 16))).resize(qrSize, qrSize).png().toBuffer();
  const layers = [{ input: subject, top: 0, left: 580 }, { input: mark, top: 517, left: 53 }];
  const label = async (value, size, top, maxWidth) => {
    const input = await sharp({ text: {
      text: '<span foreground="#ffffff">' + value + '</span>', rgba: true,
      font: 'Manrope Bold ' + size, fontfile: publicFile('fonts/manrope/manrope-v23-latin.woff2'),
    } }).resize({ width: maxWidth, withoutEnlargement: true }).png().toBuffer();
    layers.push({ input, left: 60, top });
  };
  await label('RIFTN ARCADE', 20, 66, 420);
  await label('SCAMS AND', 76, 158, 512);
  await label('E-CRIMES', 76, 241, 512);
  await label('COMMISSION', 76, 324, 512);
  await label('Check a case or report a scam', 27, 431, 510);
  layers.push({ input: code, left: 1164 - qrSize, top: 594 - qrSize });
  return sharp({ create: { width: 1200, height: 630, channels: 3, background: '#090909' } })
    .composite(layers).jpeg({ quality: 93, chromaSubsampling: '4:4:4' }).toBuffer();
}
