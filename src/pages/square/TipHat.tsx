import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import Close from '@/components/ui/cut-icons/close';
import Coins from '@/components/ui/cut-icons/coins';
import { formatCount } from '@/lib/format-count';
import type { SquareLine, TipTrouble } from './useSquare';

const Buy = lazy(() => import('@/components/app/live/LiveGiftBuyDrawer').then(({ LiveGiftBuyDrawer }) => ({ default: LiveGiftBuyDrawer })));

/**
 * The hat of a street performer, for whoever tapped them or looks into it. Nothing is taken
 * before the amount has been picked and then confirmed. `to` is the
 * performer's id on the server; the magician, the mime, the statue and the
 * busker all use this one. So does the fountain, where it is called a wish.
 */
export function TipHat({ to, square, embedded, signIn, onOpen }: { to: string; square: SquareLine; embedded: boolean; signIn: () => void; /** From here on a glance aside does not take it away. */ onOpen: () => void }) {
  const { t, i18n } = useTranslation(), { tips, me, purse, tip } = square;
  const [open, setOpen] = useState(false);
  const [pick, setPick] = useState(0);
  /** What they typed, where they would rather not take a quick pick. */
  const [typed, setTyped] = useState('');
  const [has, setHas] = useState<number | null>(null);
  const [state, setState] = useState<'pick' | 'sending' | 'thanks'>('pick');
  const [trouble, setTrouble] = useState<TipTrouble>();
  const [buying, setBuying] = useState(false);
  /** One for each tip. Sent again after a lost answer, the same one is never charged twice. */
  const key = useRef(''), panel = useRef<HTMLElement>(null);
  const look = useCallback(() => void purse().then(reply => { if (typeof reply.balance === 'number') setHas(reply.balance); }), [purse]);
  useEffect(() => { if (open) { look(); panel.current?.focus(); } }, [open, look]);
  useEffect(() => {
    if (state !== 'thanks') return;
    const timer = setTimeout(() => { setState('pick'); setPick(0); setTyped(''); setOpen(false); }, 2600);
    return () => clearTimeout(timer);
  }, [state]);

  if (!tips?.to.includes(to)) return null;
  const short = trouble === 'short' || pick > 0 && has !== null && has < pick;
  const choose = (amount: number) => { key.current = crypto.randomUUID(); setPick(amount); setTrouble(undefined); };
  const pay = async () => {
    if (!pick || state !== 'pick') return;
    setState('sending'); setTrouble(undefined);
    const reply = await tip({ to, amount: pick, key: key.current });
    if (reply.error) { setTrouble(reply.error); setState('pick'); return; }
    if (typeof reply.balance === 'number') setHas(reply.balance);
    setState('thanks');
  };
  const why = trouble && ({
    signin: t('square.tipSignIn', 'Sign in to leave a tip'), kids: t('square.tipKids', 'Tips are off in Kids Mode'), slow: t('square.slow', 'Give it a second, then try again'),
    refused: t('square.tipRefused', 'This account can’t send tokens right now'), away: t('square.tipLost', 'No answer yet. Try again, you will only pay once'), short: '',
  } as Record<string, string>)[trouble];

  const words = to === 'fountain' ? {
    offer: t('square.wish', 'Make a wish'), thanks: t('square.wishThanks', 'Your wish is in the water'), where: t('square.wishWhere', 'It is only for luck. Your coins are tokens and go to Riftn.'),
    have: (tokens: string) => t('square.wishHave', { defaultValue: 'You have {{tokens}} tokens. It is only for luck, and your coins go to Riftn.', tokens }), pay: (tokens: string) => t('square.wishPay', { defaultValue: 'Throw in {{tokens}} tokens', tokens }),
  } : {
    offer: t('square.tip', 'Leave a tip'), thanks: t('square.tipThanks', 'Thank you! Watch what happens'), where: t('square.tipWhere', 'Tips are in tokens and go to Riftn.'),
    have: (tokens: string) => t('square.tipHave', { defaultValue: 'You have {{tokens}} tokens. Tips go to Riftn.', tokens }), pay: (tokens: string) => t('square.tipPay', { defaultValue: 'Tip {{tokens}} tokens', tokens }),
  };
  if (!open) return <button className="square-main square-offer" onClick={() => { if (!me.signedIn) { signIn(); return; } onOpen(); setOpen(true); }}>{words.offer}</button>;
  return <section ref={panel} tabIndex={-1} className="square-panel square-tip" aria-label={words.offer} onKeyDown={event => { if (event.key === 'Escape') setOpen(false); }}>
    <header><h2>{words.offer}</h2><button className="square-icon" aria-label={t('common.close', 'Close')} onClick={() => setOpen(false)}><Close /></button></header>
    {state === 'thanks' ? <p role="status" className="square-thanks">{words.thanks}</p> : <>
      <div className="square-row" role="group" aria-label={t('square.tipAmount', 'How many tokens')}>
        {tips.amounts.map(amount => <button key={amount} aria-pressed={!typed && pick === amount} disabled={state === 'sending'} onClick={() => { setTyped(''); choose(amount); }}><Coins />{formatCount(amount)}</button>)}
      </div>
      {!!tips.least && <form className="square-own" onSubmit={event => { event.preventDefault(); if (!short) void pay(); }}>
        <input inputMode="numeric" enterKeyHint="done" autoComplete="off" value={typed} disabled={state === 'sending'} aria-label={t('square.tipOwn', 'Or type an amount')} placeholder={t('square.tipOwn', 'Or type an amount')}
          onChange={event => { const digits = event.target.value.replace(/\D/g, '').replace(/^0+/, '').slice(0, 9); setTyped(digits); choose(Number(digits)); }} />
      </form>}
      <p>{has === null ? words.where : words.have(formatCount(has))}</p>
      {short && <p role="alert">{t('square.tipShort', 'Not enough tokens for this tip')}</p>}
      {why && <p role="alert">{why}</p>}
      {short && !embedded ? <button className="square-main" onClick={() => setBuying(true)}>{t('square.tipBuy', 'Get tokens')}</button>
        : <button className="square-main" disabled={!pick || short || state === 'sending'} onClick={() => void pay()}>{state === 'sending' ? t('square.tipSending', 'Sending…') : pick ? words.pay(pick.toLocaleString(i18n.language)) : t('square.tipPick', 'Pick an amount')}</button>}
    </>}
    {buying && <Suspense fallback={null}><Buy open onOpenChange={setBuying} returnTo={t('square.title', 'Town Hall Square')} onFunded={() => { setTrouble(undefined); look(); }} /></Suspense>}
  </section>;
}
