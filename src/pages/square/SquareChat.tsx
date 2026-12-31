import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import Chat from '@/components/ui/cut-icons/chat';
import Close from '@/components/ui/cut-icons/close';
import Send from '@/components/ui/cut-icons/send';
import type { Refusal, SquareLine } from './useSquare';

/** Talk in text with the people around you. */
export function SquareChat({ square: { state, me, lines, say }, refused, signIn }: { square: SquareLine; refused: (why: Refusal) => string; signIn: () => void }) {
  const { t, i18n } = useTranslation();
  const [open, setOpen] = useState(() => innerWidth > 1100 && innerHeight > 620);
  const [text, setText] = useState('');
  const [trouble, setTrouble] = useState<Refusal>();
  const [seen, setSeen] = useState(0);
  const list = useRef<HTMLUListElement>(null), input = useRef<HTMLInputElement>(null), last = lines.filter(({ at }) => !at).pop()?.id ?? 0;
  useEffect(() => { if (open) { setSeen(last); list.current?.scrollTo({ top: list.current.scrollHeight }); } }, [open, last, lines.length]);
  useEffect(() => {
    const type = (event: KeyboardEvent) => {
      const at = event.target as HTMLElement;
      if (event.key !== 'Enter' || at.closest?.('input,textarea,button,a')) return;
      event.preventDefault(); setOpen(true); requestAnimationFrame(() => input.current?.focus());
    };
    addEventListener('keydown', type);
    return () => removeEventListener('keydown', type);
  }, []);
  const send = async (event: FormEvent) => {
    event.preventDefault();
    const line = text.trim();
    if (!line) return;
    setText(''); setTrouble(undefined);
    const error = await say(line);
    if (error) { setTrouble(error); setText(now => now || line); }
  };
  const title = t('square.chat', 'Chat');
  if (!open) return <button className="square-icon square-chat-open" data-unread={last > seen || undefined} aria-label={title} onClick={() => setOpen(true)}><Chat /></button>;
  return <aside className="square-panel square-chat" aria-label={title}>
    <header><h2>{title}</h2><button className="square-icon" aria-label={t('common.close', 'Close')} onClick={() => setOpen(false)}><Close /></button></header>
    <ul ref={list} aria-live="polite">
      {!lines.length && <li className="square-hush">{t('square.quiet', 'Say hi. Everyone in the square will see it.')}</li>}
      {lines.map(({ id, n, name, text: words, at, own }) => <li key={id}><b>{own || n === me.n ? t('square.you', 'You') : name}</b> <span dir="auto">{words}</span>{at && <> <time dateTime={new Date(at).toISOString()}>{new Date(at).toLocaleTimeString(i18n.language, { hour: 'numeric', minute: '2-digit' })}</time></>}</li>)}
    </ul>
    {trouble && <p role="alert">{refused(trouble)}</p>}
    {me.signedIn ? <form onSubmit={send}>
      <input ref={input} value={text} onChange={event => setText(event.target.value)} maxLength={200} enterKeyHint="send" autoComplete="off" disabled={state !== 'in'}
        onKeyDown={event => { if (event.key === 'Escape') event.currentTarget.blur(); }} placeholder={t('square.say', 'Say something')} aria-label={t('square.say', 'Say something')} />
      <button className="square-icon" aria-label={t('square.send', 'Send')} disabled={!text.trim() || state !== 'in'}><Send /></button>
    </form> : <button className="square-main" onClick={signIn}>{t('square.signIn', 'Sign in to talk')}</button>}
  </aside>;
}
