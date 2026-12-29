import { useEffect, useRef, useState, useSyncExternalStore, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { Hand } from 'lucide-react';
import X from '@/components/ui/cut-icons/close';
import VolumeX from '@/components/ui/cut-icons/mute';
import Volume2 from '@/components/ui/cut-icons/volume';
import { formatCount } from '@/lib/format-count';
import { gameVoice } from '@/lib/game-voice/game-voice';
import type { Refusal, Said, useTogether } from './useTogether';

type Props = { together: ReturnType<typeof useTogether>; signIn: () => void; voice: boolean; hidden: boolean };

/** Talk to the other people in HQ. A panel beside the room on a computer, a sheet over it on a phone. */
export function HqChat({ together: { state, guest, own, people, lines, waves, say, emote }, signIn, voice, hidden }: Props) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(() => innerWidth > 1100 && innerHeight > 620);
  const [who, setWho] = useState(false);
  const [text, setText] = useState('');
  const [trouble, setTrouble] = useState<Refusal>();
  const [seen, setSeen] = useState(0);
  const [fresh, setFresh] = useState(false);
  const call = useSyncExternalStore(gameVoice.subscribe, gameVoice.getState, gameVoice.getState);
  const list = useRef<HTMLUListElement>(null), input = useRef<HTMLInputElement>(null);
  const last = lines[lines.length - 1]?.id ?? 0;
  useEffect(() => {
    if (!open) return;
    setSeen(last);
    list.current?.scrollTo({ top: list.current.scrollHeight });
  }, [open, last, who, hidden]);
  // While chat is closed, new lines show over the room for a moment.
  useEffect(() => {
    if (!last) return;
    setFresh(true);
    const timer = setTimeout(setFresh, 9000, false);
    return () => clearTimeout(timer);
  }, [last]);
  useEffect(() => {
    const type = (event: KeyboardEvent) => {
      const at = event.target as HTMLElement;
      // Enter still presses a button that was reached with the keyboard.
      if (hidden || event.key !== 'Enter' || at.closest?.('input,textarea') || at.closest?.('button,a')?.matches(':focus-visible')) return;
      event.preventDefault(); setOpen(true); requestAnimationFrame(() => input.current?.focus());
    };
    addEventListener('keydown', type);
    return () => removeEventListener('keydown', type);
  }, [hidden]);
  const problem: Partial<Record<Refusal, string>> = {
    slow: t('hq.slow', 'Give it a second, then send again'), refused: t('hq.refused', 'That message can’t be sent here'),
    banned: t('hq.muted', 'You can’t chat right now'), signin: t('hq.signIn', 'Sign in to chat'), away: t('hq.reconnecting', 'Reconnecting'),
  };
  const send = async (event: FormEvent) => {
    event.preventDefault();
    const line = text.trim();
    if (!line) return;
    setText(''); setTrouble(undefined);
    const refusal = await say(line);
    if (refusal) { setTrouble(refusal); setText(now => now || line); }
  };
  const total = state === 'in' ? people.length + 1 : 0, unread = !open && last > seen;
  const act = (line: Said, { name, did } = line) => did === 'dance' ?
    own(line) ? t('hq.youCelebrated', 'You started a celebration') : t('hq.celebrated', { defaultValue: '{{name}} started a celebration', name }) :
    own(line) ? t('hq.youWaved', 'You waved') : t('hq.waved', { defaultValue: '{{name}} waved', name });
  const hand = waves > 0 && <span key={waves} className="hq-hand" aria-hidden="true"><Hand strokeWidth={1.6} /></span>;
  const heard = new Map(call.people.map(person => [person.name, person]));
  const title = t('hq.chat', 'Chat'), hereNow = t('hq.hereNow', 'In HQ now');
  const status = state === 'moved' ? t('hq.moved', 'You’re in HQ on another screen') : state === 'joining' && !guest ? t('hq.reconnecting', 'Reconnecting') : '';

  if (hidden) return null;
  if (!open) return <>
    {hand}
    {unread && fresh && <ul className="hq-heard" aria-live="polite">{lines.filter(({ id }) => id > seen).slice(-2).map(line =>
      <li key={line.id}>{line.did ? <b>{act(line)}</b> : <><b>{line.name}</b> {line.text}</>}</li>)}</ul>}
    <button className="hq-chat-open" data-unread={unread || undefined} aria-label={title + ' · ' + hereNow + ' ' + formatCount(total)} onClick={() => setOpen(true)}>
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M4 5h16v11H10l-5 4v-4H4z" /></svg>
      {title}{total > 0 && <b>{formatCount(total)}</b>}</button>
  </>;
  return <>{hand}<aside className="hq-chat" aria-label={title}>
    <div className="hq-chat-top">
      <button aria-expanded={who} onClick={() => setWho(now => !now)}><i aria-hidden="true" />{hereNow} {total > 0 && <b>{formatCount(total)}</b>}</button>
      <button onClick={() => emote('wave')} disabled={state !== 'in'}>{t('hq.wave', 'Wave')}</button>
      {voice && call.phase === 'on' && <button aria-pressed={call.live} data-talking={call.speaking || undefined} onClick={() => void (call.needsTap ? gameVoice.resume() : gameVoice.toggleMic())}>
        {call.live ? t('arcade.voice.micOn', 'Mic on') : t('arcade.voice.micOff', 'Mic off')}</button>}
      <button className="hq-chat-close" aria-label={t('common.close', 'Close')} onClick={() => { setSeen(last); setOpen(false); }}><X aria-hidden className="h-[18px] w-[18px]" /></button>
    </div>
    {status && <p role="status">{status}</p>}
    {who ? <ul className="hq-said">
      <li><b>{t('hq.you', 'You')}</b></li>
      {people.slice(0, 100).map(({ id, name }) => {
        const speaker = heard.get(name);
        return <li key={id} data-talking={(speaker?.speaking && !speaker.muted) || undefined}><b>{name}</b>
          {voice && speaker?.here && <button aria-pressed={speaker.muted} aria-label={speaker.muted ? t('arcade.voice.unmutePlayer', { defaultValue: 'Unmute {{name}}', name }) : t('arcade.voice.mutePlayer', { defaultValue: 'Mute {{name}}', name })}
            onClick={() => gameVoice.toggleMute(speaker.uid)}>{speaker.muted ? <VolumeX aria-hidden className="h-4 w-4" /> : <Volume2 aria-hidden className="h-4 w-4" />}</button>}</li>;
      })}
      {people.length > 100 && <li>+{formatCount(people.length - 100)}</li>}
    </ul> : <ul className="hq-said" ref={list} aria-live="polite">
      {!lines.length && !status && <li className="hq-hush">{people.length ? t('hq.sayHi', 'Say hi to everyone here') : t('hq.alone', 'Nobody else is here yet')}</li>}
      {lines.map(line => <li key={line.id} data-mine={own(line) || undefined} data-sending={line.sending || undefined}>{line.did ? <b>{act(line)}</b> :
        <><b>{own(line) ? t('hq.you', 'You') : line.name}</b> <span dir="auto">{line.text}</span></>}</li>)}
    </ul>}
    {trouble && problem[trouble] && <p role="alert">{problem[trouble]}</p>}
    {guest ? <button className="hq-ask" onClick={signIn}>{t('hq.signIn', 'Sign in to chat')}</button> :
      <form onSubmit={send}><input ref={input} value={text}
        onKeyDown={event => { if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); event.currentTarget.blur(); } }}
        onChange={event => setText(event.target.value)} maxLength={200} enterKeyHint="send" autoComplete="off"
        placeholder={t('hq.say', 'Say something')} aria-label={t('hq.say', 'Say something')} disabled={state === 'moved'} />
        <button className="hq-ask" disabled={!text.trim() || state === 'moved'}>{t('hq.send', 'Send')}</button></form>}
  </aside></>;
}
