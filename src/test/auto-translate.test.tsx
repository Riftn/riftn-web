import { articleAccess, articleRestrictions, articleTranslation, openArticleTranslation, takeArticleTranslation, translateArticleLines } from '@/lib/article-translation';
/**
 * Auto-translation: what it asks for, and when.
 *
 * The bug these cover: `useUserLanguage` used to report 'en' on the first
 * render and correct itself in an effect. Auto-translate fired on that first
 * render, so the request went out asking for English — and the corrected
 * request that followed was rejected by a guard that read the in-flight flag
 * off stale render state. The result was that auto-translate did nothing at all
 * for anyone not reading in English, while still spending a round trip per post
 * on screen.
 *
 * Every test translates its OWN text, and that is load-bearing. The component
 * caches translations in memory and mirrors them to localStorage on a
 * coalescing 1s timer. `vi.resetModules()` drops the module but cannot cancel a
 * timer the abandoned copy already scheduled, so that write lands during a
 * LATER test — after its `localStorage.clear()` — and the next fresh import
 * reads it back at module scope. A test sharing text with an earlier one then
 * finds it already translated, sends no request, and fails on a count it should
 * have met. Which test lost depended on how long the ones before it took, which
 * is why this file failed roughly one run in twelve on main and took four
 * commits red with it. Distinct text per test makes a stale entry unable to
 * satisfy anybody.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, renderHook, screen, waitFor, cleanup, act } from '@testing-library/react';

const invoke = vi.fn();

vi.mock('@/integrations/supabase/client', () => ({
  supabase: { functions: { invoke: (...args: unknown[]) => invoke(...args) } },
}));

// The i18n bundle load is irrelevant here and pulls in the whole locale stack.
vi.mock('@/i18n', () => ({
  default: { language: 'en', changeLanguage: vi.fn() },
  loadLanguage: vi.fn().mockResolvedValue(true),
}));

/**
 * One post body per test. They only have to differ from each other — the
 * cache is keyed on the exact text — and be long enough in Latin script to
 * clear the short-post guard.
 */
const POSTS = {
  readerLanguage: 'The staking programme opens on Monday and rewards are paid weekly.',
  alreadyInLanguage: 'The governance vote closes on Friday and quorum is already met.',
  optedOut: 'The creator fund pays out on the first of the month, in DHB.',
  poisonedResponse: 'The badge ladder is recalculated nightly from the previous day.',
  sharedByThree: 'The stage recording is ready to watch about a minute after it ends.',
  plainlyEnglish: 'The livestream schedule for this week is up and you can set a reminder.',
  heldUntilLoaded:'The referral bonus lands once the invited account posts for the first time.',
};
const TRANSLATED = 'El programa de staking abre el lunes y las recompensas se pagan semanalmente.';

async function renderTranslatable(text: string) {
  const { TranslatableText } = await import('@/components/app/TranslatableText');
  return render(<TranslatableText text={text} as="p" publicContent />);
}

beforeEach(() => {
  vi.resetModules();
  invoke.mockReset();
  localStorage.clear();
  localStorage.setItem('user-preferred-language', 'es');
  invoke.mockResolvedValue({ data: { translatedText: TRANSLATED, detectedLanguage: { language: 'en' } }, error: null });
  // jsdom reports 'complete', which is what a real page reaches before any of
  // this is allowed to run. The deferral itself is asserted separately below.
  Object.defineProperty(document, 'readyState', { value: 'complete', configurable: true });
});

afterEach(cleanup);

describe('auto-translate', () => {
  it('keeps the original when a cached and fresh translation use the wrong script', async () => {
    const text = 'Display current and past viewers everywhere';
    const wrong = '显示当前和过去的所有观看者，到处显示。';
    localStorage.setItem('dehub-translation-cache-v5', JSON.stringify([
      [`${text}-es`, { translated: wrong, sourceLang: 'en' }],
    ]));
    invoke.mockResolvedValueOnce({ data: { translatedText: wrong }, error: null });
    const { useTranslation } = await import('@/components/app/TranslatableText');
    const { result } = renderHook(() => useTranslation(text, false, undefined, true));

    await act(async () => { await result.current.handleTranslate(); });
    expect(result.current.isTranslated).toBe(false);
    expect(invoke).toHaveBeenCalledTimes(1);
  });

  it.each([false, true])('keeps English wording when the source matches the target (cached: %s)', async (cached) => {
    const text = cached ? 'The meeting starts at noon today.' : 'The meeting starts at noon tomorrow.';
    const rewrite = 'The meeting begins at midday.';
    localStorage.setItem('user-preferred-language', 'en');
    if (cached) {
      localStorage.setItem('dehub-translation-cache-v5', JSON.stringify([
        [`${text}-en`, { translated: rewrite, sourceLang: 'unknown', lang: 'en-US' }],
      ]));
    }
    invoke.mockResolvedValue({ data: { translatedText: rewrite, detectedLanguage: { language: 'en-US' } }, error: null });
    const { useTranslation } = await import('@/components/app/TranslatableText');
    const { result } = renderHook(() => useTranslation(text, false));

    await act(async () => { await result.current.handleTranslate(); });
    expect(result.current.isTranslated).toBe(false);
    expect(invoke).toHaveBeenCalledTimes(cached ? 0 : 1);
  });

  it('recognizes an unlabelled echo of a chat line already in the reader language', async () => {
    localStorage.setItem('user-preferred-language', 'en');
    const text = 'Yes, I should have a bitter coffee.';
    invoke.mockResolvedValue({ data: { translatedText: text, detectedLanguage: { language: 'auto' } }, error: null });
    const { setAutoTranslateEnabled } = await import('@/lib/auto-translate-setting');
    setAutoTranslateEnabled(false);
    const { useTranslation } = await import('@/components/app/TranslatableText');
    const { result } = renderHook(() => useTranslation(text, 'chat'));

    await act(async () => { await result.current.handleTranslate(); });
    expect(result.current.isTranslated).toBe(false);
    expect(result.current.error).toBe('Already in your language');
    await act(async () => { await result.current.handleTranslate(); });
    expect(invoke).toHaveBeenCalledTimes(1);
  });

  it.each(['chat', 'post'])('retries stored and fresh unconfirmed %s echoes on a tap', async (kind) => {
    const chat = kind === 'chat';
    const text = 'I guess four hours of sleep is enough.';
    localStorage.setItem('dehub-translation-cache-v5', JSON.stringify([
      [`${text}-es${chat ? '-chat-private' : ''}`, { translated: text, sourceLang: 'unknown' }],
    ]));
    invoke.mockResolvedValueOnce({ data: { translatedText: text }, error: null })
      .mockResolvedValueOnce({ data: { translatedText: 'Supongo que cuatro horas de sueño son suficientes.' }, error: null });
    const { setAutoTranslateEnabled } = await import('@/lib/auto-translate-setting');
    setAutoTranslateEnabled(false);
    const { useTranslation } = await import('@/components/app/TranslatableText');
    const { result } = renderHook(() => useTranslation(text, chat ? 'chat' : false, undefined, !chat));

    await act(async () => { await result.current.handleTranslate(); });
    expect(result.current.isTranslated).toBe(false);
    if (chat) expect(result.current.error).toBe('Translation unavailable');
    await act(async () => { await result.current.handleTranslate(); });
    expect(result.current.isTranslated).toBe(true);
    expect(result.current.translatedText).toBe('Supongo que cuatro horas de sueño son suficientes.');
    expect(invoke).toHaveBeenCalledTimes(2);
  });

  it('says nothing when a translation nobody asked for fails', async () => {
    localStorage.setItem('user-preferred-language', 'en');
    invoke.mockResolvedValue({ data: null, error: new Error('down') });
    const { setAutoTranslateEnabled } = await import('@/lib/auto-translate-setting');
    setAutoTranslateEnabled(true);
    await renderTranslatable('La reunión de la comunidad empieza esta tarde a las seis.');
    await vi.waitFor(() => expect(invoke).toHaveBeenCalled());
    await act(async () => { await new Promise((r) => setTimeout(r, 50)); });
    expect(document.body.textContent).not.toContain('Translation unavailable');
  });

  it('reacts when enabled without remounting the post', async () => {
    const { setAutoTranslateEnabled } = await import('@/lib/auto-translate-setting');
    setAutoTranslateEnabled(false);
    await renderTranslatable('The new community gathering begins later this afternoon.');
    expect(invoke).not.toHaveBeenCalled();
    act(() => setAutoTranslateEnabled(true));
    await waitFor(() => expect(screen.getByText(TRANSLATED)).toBeInTheDocument());
  });

  it('reschedules work cancelled before page load when re-enabled', async () => {
    Object.defineProperty(document, 'readyState', { value: 'loading', configurable: true });
    const { setAutoTranslateEnabled } = await import('@/lib/auto-translate-setting');
    await renderTranslatable('Voici une nouvelle annonce pour tous les membres de notre communauté.');
    act(() => setAutoTranslateEnabled(false));
    act(() => setAutoTranslateEnabled(true));
    Object.defineProperty(document, 'readyState', { value: 'complete', configurable: true });
    act(() => window.dispatchEvent(new Event('load')));
    await waitFor(() => expect(invoke).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(screen.getByText(TRANSLATED)).toBeInTheDocument());
  });

  it('translates a short caption shared with the mobile regression', async () => {
    await renderTranslatable('Bom dia pessoal');
    await waitFor(() => expect(invoke).toHaveBeenCalledTimes(1));
  });

  it('leaves text plainly in the reader\'s own language as written', async () => {
    localStorage.setItem('user-preferred-language', 'tr');
    const text = 'Bugün yeni özellikleri deniyoruz, herkese teşekkürler';
    await renderTranslatable(text);
    await new Promise(resolve => setTimeout(resolve, 50));
    expect(invoke).not.toHaveBeenCalled();
    expect(screen.getByText(text)).toBeInTheDocument();
  });

  it('asks for Traditional Chinese when the source already uses Han characters', async () => {
    localStorage.setItem('user-preferred-language', 'zh_tw');
    const text = '欢迎大家来这里看看';
    const traditional = '歡迎大家來這裡看看';
    invoke.mockResolvedValue({ data: { translatedText: traditional }, error: null });
    await renderTranslatable(text);
    await waitFor(() => expect(screen.getByText(traditional)).toBeInTheDocument());
    expect(invoke).toHaveBeenCalledWith('translate-text', { body: { text, targetLang: 'zh_tw', public: true } });
  });

  it('discards an old language response without blocking the new language', async () => {
    let answerOld!: (value: unknown) => void;
    let answerNew!: (value: unknown) => void;
    invoke
      .mockImplementationOnce(() => new Promise(resolve => { answerOld = resolve; }))
      .mockImplementationOnce(() => new Promise(resolve => { answerNew = resolve; }));
    const { useTranslation } = await import('@/components/app/TranslatableText');
    const { applyResolvedLanguage } = await import('@/lib/user-language-store');
    const { result } = renderHook(() => useTranslation('The afternoon broadcast begins after the community meeting.', false));
    act(() => { void result.current.handleTranslate(); });
    act(() => applyResolvedLanguage('fr'));
    act(() => { void result.current.handleTranslate(); });
    expect(invoke).toHaveBeenCalledTimes(2);
    await act(async () => answerOld({ data: { translatedText: 'old language' }, error: null }));
    expect(result.current.isTranslated).toBe(false);
    expect(result.current.isLoading).toBe(true);
    await act(async () => answerNew({ data: { translatedText: 'new language' }, error: null }));
    expect(result.current.translatedText).toBe('new language');
  });

  it('resets translated text when the same component receives another post', async () => {
    const { useTranslation } = await import('@/components/app/TranslatableText');
    const { result, rerender } = renderHook(({ text }) => useTranslation(text, false), {
      initialProps: { text: 'The first announcement covers our plans for tomorrow evening.' },
    });
    await act(async () => { await result.current.handleTranslate(); });
    expect(result.current.isTranslated).toBe(true);
    rerender({ text: 'The second announcement covers a different event next month.' });
    expect(result.current.isTranslated).toBe(false);
    expect(result.current.translatedText).toBe('');
    await act(async () => { await result.current.handleTranslate(); });
    expect(invoke).toHaveBeenCalledTimes(2);
  });

  it('keeps show original selected when an earlier translation finishes', async () => {
    let answer!: (value: unknown) => void;
    invoke.mockImplementationOnce(() => new Promise(resolve => { answer = resolve; }));
    const { useTranslation } = await import('@/components/app/TranslatableText');
    const { result } = renderHook(() => useTranslation('The recording from yesterday is now available for everyone.', false));
    act(() => { void result.current.handleTranslate(); });
    act(() => result.current.handleShowOriginal());
    await act(async () => answer({ data: { translatedText: TRANSLATED }, error: null }));
    expect(result.current.isTranslated).toBe(false);
  });

  it("asks for the reader's language, not the default, and asks once", async () => {
    const post = POSTS.readerLanguage;
    await renderTranslatable(post);

    await waitFor(() => expect(invoke).toHaveBeenCalled());
    await waitFor(() => expect(screen.getByText(TRANSLATED)).toBeInTheDocument());

    // The regression: the first (and only) request must carry 'es'. It used to
    // carry 'en' — the value the language hook happened to start at.
    expect(invoke).toHaveBeenCalledTimes(1);
    expect(invoke).toHaveBeenCalledWith('translate-text', { body: { text: post, targetLang: 'es', public: true } });
  });

  it('leaves the text alone when the post is already in the reader language', async () => {
    const post = POSTS.alreadyInLanguage;
    invoke.mockResolvedValue({ data: { translatedText: post, sameLanguage: true }, error: null });
    await renderTranslatable(post);

    await waitFor(() => expect(invoke).toHaveBeenCalled());
    expect(screen.getByText(post)).toBeInTheDocument();

    const { useTranslation } = await import('@/components/app/TranslatableText');
    const { result } = renderHook(() => useTranslation(post, false, undefined, true));
    await act(async () => { await result.current.handleTranslate(); });
    expect(result.current.isTranslated).toBe(false);
    expect(invoke).toHaveBeenCalledTimes(1);
  });

  it('sends nothing when the post is plainly in the reader language already', async () => {
    localStorage.setItem('user-preferred-language', 'en');
    await renderTranslatable(POSTS.plainlyEnglish);

    await new Promise((r) => setTimeout(r, 50));
    expect(invoke).not.toHaveBeenCalled();
    expect(screen.getByText(POSTS.plainlyEnglish)).toBeInTheDocument();
  });

  it('does not translate when the call site opts out', async () => {
    const { TranslatableText } = await import('@/components/app/TranslatableText');
    render(<TranslatableText text={POSTS.optedOut} as="p" auto={false} />);

    // Give the queue every chance to run.
    await new Promise((r) => setTimeout(r, 50));
    expect(invoke).not.toHaveBeenCalled();
    expect(screen.getByText(POSTS.optedOut)).toBeInTheDocument();
  });

  it('does not auto-translate a short Latin post', async () => {
    await renderTranslatable('nice');

    // Give the queue every chance to run. A word of Latin script cannot be
    // told apart from the reader's own language, so asking is how a post ends
    // up "translated" into junk or into itself.
    await new Promise((r) => setTimeout(r, 50));
    expect(invoke).not.toHaveBeenCalled();
    expect(screen.getByText('nice')).toBeInTheDocument();
  });

  it('never auto-translates a Latin-script live chat line', async () => {
    const { TranslatableText } = await import('@/components/app/TranslatableText');
    render(<TranslatableText text="hiya bashmo bro" as="p" auto="chat" />);

    await new Promise((r) => setTimeout(r, 50));
    expect(invoke).not.toHaveBeenCalled();
    expect(screen.getByText('hiya bashmo bro')).toBeInTheDocument();
  });

  it('auto-translates a live chat line in a script that names itself', async () => {
    const LINE = 'привет всем';
    const { TranslatableText } = await import('@/components/app/TranslatableText');
    render(<TranslatableText text={LINE} as="p" auto="chat" />);

    await waitFor(() => expect(invoke).toHaveBeenCalled());
    // Chat is private unless the call site marks it public.
    expect(invoke).toHaveBeenCalledWith('translate-text', { body: { text: LINE, targetLang: 'es', purpose: 'chat' } });
  });

  it('translates every line in a burst once one of them shows the sender writes another language', async () => {
    localStorage.setItem('user-preferred-language', 'en');
    // Turkish on its own words, then a line too short to tell by itself.
    const FIRST = 'merhaba nasılsın kardeşim';
    const SECOND = 'yarın geliyorum';
    invoke.mockResolvedValue({ data: { translatedText: 'hello', detectedLanguage: { language: 'tr' } }, error: null });
    const { useTranslation } = await import('@/components/app/TranslatableText');
    // The short line from someone else stays as typed.
    renderHook(() => useTranslation(SECOND, 'chat', undefined, false, '0xother'));
    renderHook(() => useTranslation(FIRST, 'chat', undefined, false, '0xsender'));
    renderHook(() => useTranslation(SECOND, 'chat', undefined, false, '0xsender'));

    await waitFor(() => expect(invoke).toHaveBeenCalledWith('translate-text', { body: { text: SECOND, targetLang: 'en', purpose: 'chat' } }));
    expect(invoke).toHaveBeenCalledWith('translate-text', { body: { text: FIRST, targetLang: 'en', purpose: 'chat' } });
    // One request per text: the other sender's copy of the short line shares it.
    expect(invoke).toHaveBeenCalledTimes(2);
  });

  it('asks again when a chat line fails once', async () => {
    const LINE = 'всем доброе утро';
    invoke.mockResolvedValueOnce({ data: null, error: new Error('down') });
    const { useTranslation } = await import('@/components/app/TranslatableText');
    const { result } = renderHook(() => useTranslation(LINE, 'chat', undefined, true, '0xretry'));
    await waitFor(() => expect(result.current.isTranslated).toBe(true), { timeout: 8000 });
    expect(invoke).toHaveBeenCalledTimes(2);
  }, 12000);

  it('shows a chat line it already knows without waiting or using a turn', async () => {
    const LINE = 'спокойной ночи всем';
    const { useTranslation } = await import('@/components/app/TranslatableText');
    const first = renderHook(() => useTranslation(LINE, 'chat', undefined, true, '0xknown'));
    await waitFor(() => expect(first.result.current.isTranslated).toBe(true));
    first.unmount();
    const { CHAT_TRANSLATE_HOURLY_BUDGET, takeAutoTranslateSlot } = await import('@/lib/auto-translate-budget');
    for (let i = 0; i < CHAT_TRANSLATE_HOURLY_BUDGET; i++) takeAutoTranslateSlot(Date.now(), true);
    const again = renderHook(() => useTranslation(LINE, 'chat', undefined, true, '0xknown'));
    await waitFor(() => expect(again.result.current.isTranslated).toBe(true), { timeout: 150 });
    expect(invoke).toHaveBeenCalledTimes(1);
  });

  it("does not follow a sender's language into a line plainly in the reader's own", async () => {
    localStorage.setItem('user-preferred-language', 'en');
    const { followsSpeakerLanguage } = await import('@/components/app/TranslatableText');
    expect(followsSpeakerLanguage('yarın geliyorum', 'tr', 'en')).toBe(true);
    expect(followsSpeakerLanguage('see you at the gym tomorrow', 'tr', 'en')).toBe(false);
    expect(followsSpeakerLanguage('ok', 'tr', 'en')).toBe(false);
    expect(followsSpeakerLanguage('yarın geliyorum', 'en', 'en')).toBe(false);
  });

  it('leaves a chat line with almost no letters alone', async () => {
    const { TranslatableText } = await import('@/components/app/TranslatableText');
    render(<TranslatableText text="gm 🔥" as="p" auto="chat" />);

    await new Promise((r) => setTimeout(r, 50));
    expect(invoke).not.toHaveBeenCalled();
  });

  it('still auto-translates a short post in another script', async () => {
    const JAPANESE = 'かわいい';
    invoke.mockResolvedValue({ data: { translatedText: 'cute', detectedLanguage: { language: 'ja' } }, error: null });
    await renderTranslatable(JAPANESE);

    await waitFor(() => expect(invoke).toHaveBeenCalled());
    expect(invoke).toHaveBeenCalledWith('translate-text', { body: { text: JAPANESE, targetLang: 'es', public: true } });
  });

  it('discards a response that is an API error message, not a translation', async () => {
    const post = POSTS.poisonedResponse;
    invoke.mockResolvedValue({
      data: { translatedText: 'MYMEMORY WARNING: YOU USED ALL AVAILABLE FREE TRANSLATIONS FOR TODAY' },
      error: null,
    });
    await renderTranslatable(post);

    await waitFor(() => expect(invoke).toHaveBeenCalled());
    // The prose must never render and must not be cached for later either —
    // a second mount asks again rather than replaying the poison.
    expect(screen.getByText(post)).toBeInTheDocument();
    // Nothing was cached, so a second mount asks again rather than replaying
    // the poison.
    await renderTranslatable(post);
    await waitFor(() => expect(invoke).toHaveBeenCalledTimes(2));
  });

  it('sends one request when several components show the same text', async () => {
    const post = POSTS.sharedByThree;
    const { TranslatableText } = await import('@/components/app/TranslatableText');
    render(
      <>
        <TranslatableText text={post} as="p" publicContent />
        <TranslatableText text={post} as="p" publicContent />
        <TranslatableText text={post} as="p" publicContent />
      </>,
    );

    await waitFor(() => expect(screen.getAllByText(TRANSLATED)).toHaveLength(3));
    expect(invoke).toHaveBeenCalledTimes(1);
  });

  it('holds every request until the page has loaded', async () => {
    const post = POSTS.heldUntilLoaded;
    Object.defineProperty(document, 'readyState', { value: 'loading', configurable: true });
    vi.resetModules();

    await renderTranslatable(post);
    await new Promise((r) => setTimeout(r, 50));

    // Nothing may go out while the page is still loading — auto-translation is
    // decoration and must not compete with the page it decorates.
    expect(invoke).not.toHaveBeenCalled();

    Object.defineProperty(document, 'readyState', { value: 'complete', configurable: true });
    window.dispatchEvent(new Event('load'));

    await waitFor(() => expect(invoke).toHaveBeenCalledTimes(1));
    expect(invoke).toHaveBeenCalledWith('translate-text', { body: { text: post, targetLang: 'es', public: true } });
  });
});

describe('post articles', () => {
  const markdown = '# Welcome\n\n**Read** [here](https://example.org/a)\n\n![Photo](https://example.org/b)\n\n```js\nhello()\n```';
  const translated = '# Bienvenida\n\n**Lee** [aquí](https://example.org/a)\n\n![Foto](https://example.org/b)\n\n```js\nhello()\n```';

  it('requires explicit public visibility without conflicting privacy or payment flags', () => {
    const access = (source: object, gated = false, rating = 'safe') =>
      articleAccess(articleRestrictions(source), 'public', rating, gated, false);
    const post = { visibility: 'public' };
    expect(access(post).isPublic).toBe(true);
    for (const source of [{}, { visibility: 'followers' }, { visibility: 'direct' }, { visibility: 'unknown' },
      { ...post, justMe: true }, { ...post, stream: { visibility: 'self' } }, { ...post, plansDetails: [{}] },
      { ...post, is_ppv: true }, { ...post, streamInfo: {}, stream: { streamInfo: { isPayPerView: true } } },
      { ...post, streamInfo: { isPayPerView: true } }, { ...post, is_locked: true }]) {
      expect(access(source).isPublic).toBe(false);
    }
    expect(articleAccess(undefined, 'public', 'safe', false, false).isPublic).toBe(false);
    expect(articleAccess(articleRestrictions(post), undefined, 'safe', false, false).isPublic).toBe(false);
    expect(access(post, true, 'mature').readable).toBe(false);
    expect(access(post, false, 'mature').isPublic).toBe(false);
    expect(access(post, false, 'blocked').readable).toBe(false);
    expect(access({ ...post, is_ppv: true }, true).readable).toBe(false);
  });

  it('consumes a tap once and drops it on account or access changes', () => {
    const open = () => openArticleTranslation('42', 'alice', 'visible', true);
    const read = () => takeArticleTranslation('42', 'alice', 'visible', true);
    open();
    expect(takeArticleTranslation('43', 'alice', 'visible', false)).toBe(false);
    expect(read()).toBe(true);
    expect(read()).toBe(false);
    open();
    expect(takeArticleTranslation('42', 'bob', 'visible', true)).toBe(false);
    expect(read()).toBe(false);
    open();
    expect(takeArticleTranslation('42', 'alice', 'locked', false)).toBe(false);
    expect(read()).toBe(false);
    openArticleTranslation('42', '', 'visible', true);
    expect(takeArticleTranslation('42', '', 'visible', true)).toBe(false);
    openArticleTranslation('42', 'alice', 'visible', false);
    expect(read()).toBe(false);
  });

  it('keeps long paragraphs intact and rejects missing lines and injected links', async () => {
    const body = 'long paragraph '.repeat(400);
    const plan = articleTranslation(body);
    const sizes: number[] = [];
    const result = await translateArticleLines(plan.text, async text => {
      sizes.push(text.length);
      return { translatedText: text.replace(/long/g, 'largo') };
    });
    expect(sizes.length).toBeGreaterThan(1);
    expect(Math.max(...sizes)).toBeLessThanOrEqual(3500);
    expect(plan.restore(result.translatedText).body).toBe(body.replace(/long/g, 'largo'));
    for (const translatedText of ['Merged', 'Hola\n[click](https://example.org)', 'Hola\n  # Injected', 'Hola\n<script>', 'Hola\n**bold**', 'Hola\nwww.example.org']) {
      await expect(translateArticleLines('Hello\nWorld', async () => ({ translatedText }))).rejects.toThrow();
    }
  });

  it('never sends article text automatically and reuses a translated preview on open', async () => {
    const article = articleTranslation('The body of this story', 'The news today');
    invoke.mockResolvedValueOnce({ data: { translatedText: 'Noticias de hoy' }, error: null })
      .mockResolvedValueOnce({ data: { translatedText: 'El cuerpo de la historia' }, error: null });
    const { useTranslation } = await import('@/components/app/TranslatableText');
    const { result, rerender } = renderHook((text: string) =>
      useTranslation(text, true, undefined, false, undefined, 'alice', article.preview), { initialProps: article.preview });
    await act(async () => { await result.current.handleTranslateSilently(); });
    expect(invoke).not.toHaveBeenCalled();
    await act(async () => { await result.current.handleTranslate(); });
    rerender(article.text);
    await act(async () => { await result.current.handleTranslateSilently(); });
    expect(invoke).toHaveBeenCalledTimes(1);
    await act(async () => { await Promise.all([result.current.handleTranslate(), result.current.handleTranslate()]); });
    expect(invoke).toHaveBeenCalledTimes(2);
    expect(invoke).toHaveBeenLastCalledWith('translate-text', { body: { text: 'The body of this story', targetLang: 'es' } });
    expect(result.current.translatedText).toBe('Noticias de hoy\nEl cuerpo de la historia');
  });

  it('stops a long translation on account change', async () => {
    const article = articleTranslation('A long story '.repeat(400));
    let finish!: () => void;
    invoke.mockImplementationOnce((_, { body }) => new Promise(resolve => {
      finish = () => resolve({ data: { translatedText: body.text }, error: null });
    }));
    const { useTranslation } = await import('@/components/app/TranslatableText');
    const { result, rerender } = renderHook((scope: string) =>
      useTranslation(article.text, false, undefined, false, undefined, scope), { initialProps: 'alice' });
    act(() => { void result.current.handleTranslate(); });
    rerender('bob');
    await act(async () => { finish(); });
    expect(invoke).toHaveBeenCalledTimes(1);
    expect(result.current.isTranslated).toBe(false);
  });

  it('translates the heading, summary and article together and reuses the result', async () => {
    const article = articleTranslation(markdown, 'News', 'A summary');
    invoke.mockResolvedValue({ data: { translatedText: 'Noticias\nUn resumen\nBienvenida\nLee\naquí\nFoto' }, error: null });
    const { useTranslation } = await import('@/components/app/TranslatableText');
    const { result } = renderHook(() => useTranslation(article.text, false, undefined, true, undefined, 'alice', article.preview));
    await act(async () => { await result.current.handleTranslate(); });
    expect(invoke).toHaveBeenCalledWith('translate-text', {
      body: { text: 'News\nA summary\nWelcome\nRead\nhere\nPhoto', targetLang: 'es', public: true },
    });
    expect(article.restore(result.current.translatedText)).toEqual({ title: 'Noticias', summary: 'Un resumen', body: translated });
    act(() => result.current.handleShowOriginal());
    expect(result.current.isTranslated).toBe(false);
    await act(async () => { await result.current.handleTranslate(); });
    expect(result.current.isTranslated).toBe(true);
    expect(invoke).toHaveBeenCalledTimes(1);
  });
});
