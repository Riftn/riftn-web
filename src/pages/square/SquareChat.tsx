import { lazy, memo, Suspense, useCallback, useEffect, useLayoutEffect, useRef, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { ArrowDown, Check, Copy, Smile } from 'lucide-react';
import Chat from '@/components/ui/cut-icons/chat';
import Close from '@/components/ui/cut-icons/close';
import Languages from '@/components/ui/cut-icons/language';
import Send from '@/components/ui/cut-icons/send';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { ChatLinkTextarea } from '@/components/app/chat/ChatLinkTextarea';
import { InlineEmoji } from '@/components/app/emoji/EmojiText';
import { buildAvatarUrl, buildAvatarCdnFallbackUrl } from '@/lib/media-url';
import type { Refusal, SquareLine } from './useSquare';
import { useLineWords, type Translating } from './translate';
import { chatNameColor, latestLiveLine, lineIsMine, messageTime, type Line } from './wire';

const EmojiPanel = lazy(() => import('@/components/app/emoji/EmojiPanel').then(mod => ({ default: mod.EmojiPanel })));
const NEAR_BOTTOM = 40;

const SquareChatRow = memo(function SquareChatRow({ line, mine, you, locale, copyLabel, translating: { offered, auto, asks, turn }, resized }: {
  line: Line; mine: boolean; you: string; locale: string; copyLabel: string; translating: Translating; /** The line may be taller or shorter now. */ resized: () => void;
}) {
  const { t } = useTranslation(), words = useRef<HTMLSpanElement>(null);
  const { isTranslated, translatedText, inReaderLanguage, isTooShort, isLoading, error, handleTranslate, handleShowOriginal } = useLineWords(line, mine, auto, words);
  const shown = isTranslated && translatedText ? translatedText : line.text, before = useRef({ shown, error });
  useLayoutEffect(() => {
    if (before.current.shown === shown && before.current.error === error) return;
    before.current = { shown, error }; resized();
  }, [shown, error, resized]);
  const name = mine ? you : line.name;
  const face = line.face;
  const source = face?.avatar ? buildAvatarUrl(face.address, face.avatar) : undefined;
  const fallback = face ? buildAvatarCdnFallbackUrl(face.address, source) : undefined;
  const [failed, setFailed] = useState(false), [copied, setCopied] = useState(false);
  const at = messageTime(line);
  const copy = async () => {
    try { await navigator.clipboard.writeText(shown); setCopied(true); }
    catch { /* The message remains selectable if copying is unavailable. */ }
  };
  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(false), 1500);
    return () => clearTimeout(timer);
  }, [copied]);
  return <li data-line={line.id} className="square-chat-line">
    <Avatar className="square-chat-avatar" aria-hidden="true">
      {source && <AvatarImage key={failed ? 'fallback' : 'primary'} src={failed ? fallback : source} onError={() => setFailed(true)} />}
      <AvatarFallback>{name.replace(/^@/, '').slice(0, 1).toUpperCase() || '?'}</AvatarFallback>
    </Avatar>
    <div className="square-chat-body">
      <div className="square-chat-meta">
        <b dir="auto" style={{ color: chatNameColor(line.name) }}>{name}</b>
        {at !== undefined && <time dateTime={new Date(at).toISOString()}>{new Date(at).toLocaleString(locale, {
          ...(new Date(at).toDateString() !== new Date().toDateString() && { weekday: 'short' }),
          hour: 'numeric', minute: '2-digit',
        })}</time>}
      </div>
      <span ref={words} className="square-chat-text" dir="auto"><InlineEmoji value={shown} /></span>
      {isTranslated && <button className="square-chat-original" type="button" onClick={handleShowOriginal}><Languages size={13} />{t('common.showOriginal', 'Show original')}</button>}
      {error && <span className="square-chat-note" role="status">{error}</span>}
    </div>
    {offered && !isTranslated && !isTooShort && !inReaderLanguage && <button className="square-chat-copy" type="button" disabled={isLoading} aria-busy={isLoading}
      onClick={() => asks ? turn(true) : void handleTranslate()} aria-label={t('chatHold.translate', 'Translate')} title={t('chatHold.translate', 'Translate')}><Languages /></button>}
    <button className="square-chat-copy" type="button" onClick={() => void copy()} aria-label={copyLabel} title={copyLabel}>
      {copied ? <Check /> : <Copy />}
    </button>
  </li>;
});

/** Live-chat-style text panel; it keeps the square's own proximity room and moderation. */
export function SquareChat({ square: { state, me, lines, say, earlier, hasEarlier }, refused, signIn, translating }: { square: SquareLine; refused: (why: Refusal) => string; signIn: () => void; translating: Translating }) {
  const { t, i18n } = useTranslation();
  const [open, setOpen] = useState(() => innerWidth > 1100 && innerHeight > 620);
  const [text, setText] = useState(''), [emojiOpen, setEmojiOpen] = useState(false);
  const [trouble, setTrouble] = useState<Refusal>(), [sending, setSending] = useState(false);
  const [seen, setSeen] = useState(0), [readingBack, setReadingBack] = useState(false);
  const list = useRef<HTMLUListElement>(null), input = useRef<HTMLTextAreaElement>(null);
  const busy = useRef(false), follow = useRef(true);
  const anchor = useRef<{ id: string; offset: number } | null>(null);
  const last = latestLiveLine(lines);
  const unread = lines.filter(line => line.at === undefined && line.id > seen && !lineIsMine(line, me.n)).length;
  const ready = state === 'in';
  const measure = useCallback((box: HTMLUListElement) => {
    const top = box.getBoundingClientRect().top;
    for (const row of box.children) {
      const rect = row.getBoundingClientRect();
      if (rect.bottom > top && (row as HTMLElement).dataset.line) {
        anchor.current = { id: (row as HTMLElement).dataset.line!, offset: rect.top - top };
        return;
      }
    }
    anchor.current = null;
  }, []);
  const toNewest = () => {
    const box = list.current;
    follow.current = true; anchor.current = null; setReadingBack(false); setSeen(last);
    if (box) box.scrollTop = box.scrollHeight;
  };
  const read = () => {
    const box = list.current;
    if (!box) return;
    follow.current = box.scrollHeight - box.clientHeight - box.scrollTop < NEAR_BOTTOM;
    setReadingBack(!follow.current);
    if (follow.current) { setSeen(last); anchor.current = null; }
    else measure(box);
    if (box.scrollTop < 80 && hasEarlier) void earlier();
  };
  /** Holds the view where it was: at the newest line, or at the one being read. */
  const settle = useCallback(() => {
    const box = list.current;
    if (!box) return;
    if (follow.current) box.scrollTop = box.scrollHeight;
    else if (anchor.current) {
      const row = box.querySelector<HTMLElement>('[data-line="' + anchor.current.id + '"]');
      if (row) box.scrollTop += row.getBoundingClientRect().top - box.getBoundingClientRect().top - anchor.current.offset;
      measure(box);
    }
  }, [measure]);
  useLayoutEffect(() => {
    if (!open) return;
    settle();
    if (follow.current) setSeen(last);
  }, [open, lines, last, settle]);
  useEffect(() => {
    if (open && hasEarlier && list.current && list.current.scrollTop < 80) void earlier();
  }, [open, lines, earlier, hasEarlier]);
  useEffect(() => {
    const box = list.current;
    if (!open || !box || typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(() => { if (follow.current) box.scrollTop = box.scrollHeight; });
    observer.observe(box);
    return () => observer.disconnect();
  }, [open]);
  useEffect(() => {
    const type = (event: KeyboardEvent) => {
      const at = event.target as HTMLElement;
      if (event.defaultPrevented || event.isComposing || event.key !== 'Enter' || at.closest?.('input,textarea,button,a,[contenteditable=true],[role=dialog]')) return;
      event.preventDefault(); setOpen(true); requestAnimationFrame(() => input.current?.focus());
    };
    addEventListener('keydown', type);
    return () => removeEventListener('keydown', type);
  }, []);
  const close = () => {
    follow.current = true; anchor.current = null; setReadingBack(false); setEmojiOpen(false); setOpen(false);
  };
  const send = async (event?: FormEvent) => {
    event?.preventDefault();
    const draft = text, line = draft.trim();
    if (!line || busy.current || !ready || !me.signedIn) return;
    busy.current = true; setSending(true); setTrouble(undefined);
    try {
      const error = await say(line);
      if (error) setTrouble(error);
      else {
        setText(now => now === draft ? '' : now); setEmojiOpen(false); toNewest();
      }
    } catch { setTrouble('away'); }
    finally { busy.current = false; setSending(false); }
  };
  const title = t('square.chat', 'Chat');
  if (!open) return <button className="square-icon square-chat-open" data-unread={unread > 0 || undefined} aria-label={title} aria-expanded={false} onClick={() => setOpen(true)}>
    <Chat />{unread > 0 && <span className="square-chat-count">{unread > 99 ? '99+' : unread}</span>}
  </button>;
  return <aside className="square-panel square-chat" aria-label={title}>
    <header>
      <h2>{title}</h2>
      <span className="square-chat-connection" data-ready={ready || undefined} role="status"><i />{ready ? t('square.chatConnected', 'Connected') : t('square.reconnecting', 'Reconnecting')}</span>
      {translating.offered && <button className="square-icon square-chat-translate" type="button" aria-pressed={translating.auto} aria-label={t('autoTranslate.title', 'Auto-translate')} title={t('autoTranslate.title', 'Auto-translate')}
        onClick={() => translating.turn(!translating.auto)}><Languages /></button>}
      <button className="square-icon" type="button" aria-label={t('common.close', 'Close')} onClick={close}><Close /></button>
    </header>
    <div className="square-chat-feed">
      <ul ref={list} role="log" aria-live="polite" aria-relevant="additions" onScroll={read}>
        {hasEarlier && <li><button type="button" className="square-chat-older" onClick={() => void earlier()}>{t('messages.loadOlder', 'Load older messages')}</button></li>}
        {!lines.length && <li className="square-hush">{t('square.chatNearby', 'Say hi to the people nearby.')}</li>}
        {lines.map(line => <SquareChatRow key={line.id} line={line} mine={lineIsMine(line, me.n)} you={t('square.you', 'You')} locale={i18n.language} copyLabel={t('common.copy', 'Copy')} translating={translating} resized={settle} />)}
      </ul>
      {readingBack && <button className="square-chat-jump" type="button" onClick={toNewest} aria-label={t('messages.jumpToLatest', 'Jump to latest message')}>
        {unread > 0 && <span>{unread > 99 ? '99+' : unread}</span>}<ArrowDown />
      </button>}
    </div>
    {trouble && <p role="alert">{refused(trouble)}</p>}
    {me.signedIn ? <form onSubmit={send} className="square-chat-compose">
      <div className="square-chat-field">
        <ChatLinkTextarea ref={input} value={text} onChange={event => setText(event.target.value)} maxLength={200} rows={1}
          enterKeyHint="send" autoComplete="off" disabled={!ready} placeholder={t('square.say', 'Say something')} aria-label={t('square.say', 'Say something')}
          onKeyDown={event => {
            if (event.key === 'Escape') { setEmojiOpen(false); event.currentTarget.blur(); }
            if (event.key === 'Enter' && !event.nativeEvent.isComposing && !event.shiftKey) { event.preventDefault(); void send(); }
          }} />
        <Popover open={emojiOpen} onOpenChange={setEmojiOpen}>
          <PopoverTrigger asChild><button type="button" className="square-icon" aria-label={t('emojiPicker.tabEmoji', 'Emoji')} disabled={!ready}><Smile /></button></PopoverTrigger>
          <PopoverContent side="top" align="end" className="w-[min(22rem,calc(100vw-1.5rem))] p-0" onOpenAutoFocus={event => event.preventDefault()}>
            <Suspense fallback={<p className="p-3 text-sm" role="status">{t('common.loading', 'Loading…')}</p>}>
              <EmojiPanel autoFocus={false} onSelect={emoji => {
                setText(now => now.length + emoji.length <= 200 ? now + emoji : now);
              }} />
            </Suspense>
          </PopoverContent>
        </Popover>
      </div>
      <button type="submit" className="square-icon square-chat-send" aria-label={sending ? t('square.sending', 'Sending…') : t('square.send', 'Send')} disabled={!text.trim() || !ready || sending} aria-busy={sending}><Send /></button>
    </form> : <button className="square-main" onClick={signIn}>{t('square.signIn', 'Sign in to talk')}</button>}
  </aside>;
}
