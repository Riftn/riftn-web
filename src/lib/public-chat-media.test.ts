import { describe, it, expect } from 'vitest';
import { validatePublicChatMedia, PUBLIC_CHAT_IMAGE_MAX_SIZE } from './public-chat-media';

const file = (name: string, type: string, size = 1024) => ({ name, type, size });

describe('validatePublicChatMedia', () => {
  it('accepts documents and recordings within the upload limits', () => {
    for (const [name, type] of [['a.pdf', 'application/pdf'], ['a.docx', ''], ['a.mp3', 'audio/mpeg'], ['a.mov', 'video/quicktime']]) {
      expect(validatePublicChatMedia(file(name, type)).ok).toBe(true);
    }
    expect(validatePublicChatMedia(file('a.mp4', 'video/mp4', 25 * 1024 * 1024 + 1)).ok).toBe(false);
    expect(validatePublicChatMedia(file('a.pdf', 'application/pdf', PUBLIC_CHAT_IMAGE_MAX_SIZE + 1)).ok).toBe(false);
    expect(validatePublicChatMedia(file('a.bin', '')).ok).toBe(false);
  });

  it('accepts the image types the upload function takes', () => {
    for (const type of ['image/jpeg', 'image/png', 'image/gif', 'image/webp']) {
      expect(validatePublicChatMedia(file('x', type)).ok).toBe(true);
    }
  });

  it('refuses images the upload function would reject', () => {
    const r = validatePublicChatMedia(file('x.heic', 'image/heic'));
    expect(r.ok).toBe(false);
    expect(r.error).toMatch(/JPG, PNG, GIF or WebP/);
    expect(validatePublicChatMedia(file('x.svg', 'image/svg+xml')).ok).toBe(false);
  });

  it('refuses images over the size cap', () => {
    expect(validatePublicChatMedia(file('x.png', 'image/png', PUBLIC_CHAT_IMAGE_MAX_SIZE + 1)).ok).toBe(false);
  });
});
