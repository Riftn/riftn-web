import { describe, expect, it } from 'vitest';
import { createInstance } from 'i18next';
import en from '@/i18n/locales/en.json';
import tr from '@/i18n/locales/tr.json';
import es from '@/i18n/locales/es.json';
import { shouldShowCallCard, describeCallNote, isDmCallNotice, localizeDmCallPreview } from '@/lib/dm-call-notice';

describe('DM call notice classification', () => {
  it.each([
    '📞 Voice call',
    '📹 Video call',
    '📵 Missed voice call',
  ])('recognises a real call notice: %s', (content) => {
    expect(isDmCallNotice(content)).toBe(true);
  });

  it.each([
    '😂😂',
    '😀 hello',
    '🔥',
    'ordinary message',
    '',
  ])('leaves an ordinary message in its normal bubble: %s', (content) => {
    expect(isDmCallNotice(content)).toBe(false);
  });
});

describe('reading a call note back', () => {
  it.each([
    ['📞 Voice call', { kind: 'started', video: false, duration: null }],
    ['📹 Video call', { kind: 'started', video: true, duration: null }],
    ['📞 Video call ended · 04:32', { kind: 'ended', video: true, duration: '04:32' }],
    ['📞 Voice call ended · 00:07', { kind: 'ended', video: false, duration: '00:07' }],
    ['📵 Missed video call', { kind: 'missed', video: true, duration: null }],
    ['📵 Voice call declined', { kind: 'declined', video: false, duration: null }],
  ])('%s', (content, expected) => {
    expect(describeCallNote(content)).toEqual(expected);
  });
});

describe('localized ended-call previews', () => {
  it('renders the same stored voice call in the current viewer language', async () => {
    const i18n = createInstance();
    await i18n.init({
      lng: 'es',
      resources: { en: { translation: { calls: en.calls, copy: en.copy } }, es: { translation: { calls: es.calls, copy: es.copy } } },
    });
    const notice = { content: '📞 Voice call ended · 00:07' };
    expect(localizeDmCallPreview(notice, i18n.t)).toBe('📞 Llamada de voz · Llamada terminada · 00:07');
    expect(localizeDmCallPreview({ content: '📞 Voice call' }, i18n.t)).toBe('📞 Llamada de voz');
    expect(localizeDmCallPreview({ content: '📵 Missed voice call' }, i18n.t)).toBe('📵 Llamada de voz · ' + es.calls.missed);
    expect(localizeDmCallPreview({ content: '📵 Video call declined' }, i18n.t)).toBe('📵 Videollamada · ' + es.calls.declined);
    expect(localizeDmCallPreview({ content: '📞 See you soon' }, i18n.t)).toBeUndefined();
    await i18n.changeLanguage('en');
    expect(localizeDmCallPreview(notice, i18n.t)).toBe('📞 Voice call · Call ended · 00:07');
  });

  it('handles legacy notices without a call emoji or duration', async () => {
    const i18n = createInstance();
    await i18n.init({ lng: 'es', resources: { es: { translation: { calls: es.calls, copy: es.copy } } } });
    expect(isDmCallNotice('Voice call ended')).toBe(true);
    expect(describeCallNote('Voice call ended')).toEqual({ kind: 'ended', video: false, duration: null });
    expect(localizeDmCallPreview({ content: 'Voice call ended' }, i18n.t)).toBe('📞 Llamada de voz · Llamada terminada');
    expect(localizeDmCallPreview({ content: '📞 Video call ended · 1:02:03' }, i18n.t))
      .toBe('📹 Videollamada · Llamada terminada · 1:02:03');
  });

  it('leaves ordinary, non-text and unreadable messages to the caller', () => {
    const t = createInstance().t;
    expect(localizeDmCallPreview({ content: 'The voice call ended abruptly' }, t)).toBeUndefined();
    expect(localizeDmCallPreview({ content: '📞 See you soon' }, t)).toBeUndefined();
    expect(localizeDmCallPreview({ content: 'Voice call ended', msgType: 'media' }, t)).toBeUndefined();
    expect(localizeDmCallPreview({ content: 'Voice call ended', undecryptable: true }, t)).toBeUndefined();
  });
});

describe('DM thread call cards', () => {
  const content = '📞 Voice call ended · 00:07';

  it.each(['msg', 'text', undefined, 'tip'])('recognizes an opened completed call with type %s', msgType => {
    const opened = { content, encrypted: true, msgType };
    expect(shouldShowCallCard(opened)).toBe(true);
    expect(describeCallNote(content)).toEqual({ kind: 'ended', video: false, duration: '00:07' });
  });

  it('requires an exact completed notice to override a stray tip tag', () => {
    expect(shouldShowCallCard({ msgType: 'tip', content: 'Video call ended' })).toBe(true);
    for (const body of ['', '📞 Voice call', '📞 Voice call ended early', '📞 Thanks']) {
      expect(shouldShowCallCard({ msgType: 'tip', content: body })).toBe(false);
    }
    expect(shouldShowCallCard({ msgType: 'text', content: '📞 See you soon' })).toBe(false);
    expect(shouldShowCallCard({ msgType: 'msg', content: '📞 Voice call ended early' })).toBe(false);
    for (const payment of [{ tipAmount: 5 }, { tipAmount: 0 }, { tipTxHash: 'fixture' }, { tipSymbol: 'DHB' },
      { paymentStatus: 'pending' }, { paymentTxHash: 'fixture' }]) {
      expect(shouldShowCallCard({ msgType: 'tip', content, ...payment })).toBe(false);
    }
  });

  it('does not promote hidden content or captions', () => {
    for (const flags of [{ undecryptable: true }, { isDeleted: true }, { lock: {} }, { destruct: {} },
      { encMedia: {} }, { mediaUrls: [{}] }, { msgType: 'media' }, { msgType: 'voice' }, { msgType: 'poll' }]) {
      expect(shouldShowCallCard({ content, ...flags })).toBe(false);
    }
    expect(shouldShowCallCard({ content: 'e2e:fixture' })).toBe(false);
  });
});

it('localizes unanswered call previews without rewriting the message or translating speech', async () => {
  const i18n = createInstance();
  await i18n.init({ lng: 'tr-TR', resources: { tr: { translation: tr }, en: { translation: en } } });
  const notice = Object.freeze({ content: '📵 Missed voice call' });
  expect(localizeDmCallPreview(notice, i18n.t)).toBe('📵 Sesli arama · Cevapsız arama');
  expect(localizeDmCallPreview({ content: '📵 Missed video call' }, i18n.t)).toBe('📵 Görüntülü arama · Cevapsız arama');
  expect(localizeDmCallPreview({ content: '📵 Voice call declined' }, i18n.t)).toBe('📵 Sesli arama · Arama reddedildi');
  expect(localizeDmCallPreview({ content: '📵 Video call declined' }, i18n.t)).toBe('📵 Görüntülü arama · Arama reddedildi');
  expect(localizeDmCallPreview({ content: '📞 Voice call ended · 00:07' }, i18n.t)).toBe('📞 Sesli arama · Arama sona erdi · 00:07');
  expect(localizeDmCallPreview({ content: '📵 Missed voice call yesterday' }, i18n.t)).toBeUndefined();
  expect(localizeDmCallPreview({ ...notice, undecryptable: true }, i18n.t)).toBeUndefined();
  expect(localizeDmCallPreview({ ...notice, msgType: 'media' }, i18n.t)).toBeUndefined();
  await i18n.changeLanguage('en');
  expect(localizeDmCallPreview(notice, i18n.t)).toBe('📵 Voice call · Missed call');
});

it('translates both emitted start labels and excludes ordinary text and private previews', () => {
  for (const content of ['📞 Voice call', '📹 Video call']) {
    expect(shouldShowCallCard({ content, msgType: 'msg' })).toBe(true);
    expect(describeCallNote(content)).toMatchObject({ kind: 'started', video: content.includes('Video') });
    const t = ((_key: string, options: { defaultValue: string }) => options.defaultValue) as never;
    expect(localizeDmCallPreview({ content }, t)).toBe(content);
  }
  expect(shouldShowCallCard({ content: '📵 Missed voice call yesterday' })).toBe(false);
  const content = '📵 Video call declined';
  for (const flags of [{ lock: {} }, { isDeleted: true }, { destruct: {} }, { msgType: 'tip' }]) {
    expect(localizeDmCallPreview({ content, ...flags }, createInstance().t)).toBeUndefined();
    expect(shouldShowCallCard({ content, ...flags })).toBe(false);
  }
});
