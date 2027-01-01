import { useEffect, useLayoutEffect, useRef, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import Chat from '@/components/ui/cut-icons/chat';
import Close from '@/components/ui/cut-icons/close';
import Send from '@/components/ui/cut-icons/send';
import type { Refusal, SquareLine } from './useSquare';

/** Talk in text with the people around you. */
export function SquareChat({ square: { state, me, lines, say, earlier }, refused, signIn }: { square: SquareLine; refused: (why: Refusal) => string; signIn: () => void }) {
  const { t, i18n } = useTranslation();
  const [open, setOpen] = useState(() => innerWidth > 1100 && innerHeight > 620);
  const [text, setText] = useState('');
  const [trouble, setTrouble] = useState<Refusal>();
  const [seen, setSeen] = useState(0);
  const list = useRef<HTMLUListElement>(null), input = useRef<HTMLInputElement>(null), last = lines.filter(({ at }) => !at).pop()?.id ?? 0;
  useEffect(() => { if (open) setSeen(last); }, [open, last]);
  // Whoever reads back stays where they are, also when older lines come in above. Everyone else follows the newest.
  const below = useRef(0), top = useRef<number>(undefined), mine = lines[lines.length - 1]?.n === me.n;
  const read = () => { const { scrollTop, scrollHeight, clientHeight } = list.current!; below.current = scrollHeight - clientHeight - scrollTop; if (scrollTop < 80) void earlier(); };
  useLayoutEffect(() => {
    const box = list.current; if (!box) return;
    const older = top.current !== lines[0]?.id; top.current = lines[0]?.id;
    if (below.current < 40 || mine && !older) box.scrollTop = box.scrollHeight; else if (older) box.scrollTop = box.scrollHeight - box.clientHeight - below.current;
  }, [open, lines, mine]);
  // A page can be too short to scroll, or all of it left out.
  useEffect(() => { if (open && list.current && list.current.scrollTop < 80) void earlier(); }, [open, lines, earlier]);
  const written = (at: number) => { const then = new Date(at), today = then.toDateString() === new Date().toDateString(); return then.toLocaleString(i18n.language, { ...(!today && { weekday: 'short' }), hour: 'numeric', minute: '2-digit' }); };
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
    <header><h2>{title}</h2><button className="square-icon" aria-label={t('common.close', 'Close')} onClick={() => { below.current = 0; setOpen(false); }}><Close /></button></header>
    <ul ref={list} aria-live="polite" onScroll={read}>
      {!lines.length && <li className="square-hush">{t('square.quiet', 'Say hi. Everyone in the square will see it.')}</li>}
      {lines.map(({ id, n, name, text: words, at, own }) => <li key={id}><b>{own || n === me.n ? t('square.you', 'You') : name}</b> <span dir="auto">{words}</span>{at && <> <time dateTime={new Date(at).toISOString()}>{written(at)}</time></>}</li>)}
    </ul>
    {trouble && <p role="alert">{refused(trouble)}</p>}
    {me.signedIn ? <form onSubmit={send}>
      <input ref={input} value={text} onChange={event => setText(event.target.value)} maxLength={200} enterKeyHint="send" autoComplete="off" disabled={state !== 'in'}
        onKeyDown={event => { if (event.key === 'Escape') event.currentTarget.blur(); }} placeholder={t('square.say', 'Say something')} aria-label={t('square.say', 'Say something')} />
      <button className="square-icon" aria-label={t('square.send', 'Send')} disabled={!text.trim() || state !== 'in'}><Send /></button>
    </form> : <button className="square-main" onClick={signIn}>{t('square.signIn', 'Sign in to talk')}</button>}
  </aside>;
}
