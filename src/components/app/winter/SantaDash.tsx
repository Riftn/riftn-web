import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useLocation, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Pause, Play, Shield, ShieldCheck, Trophy, Volume2, VolumeX, X } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { acquireBackgroundPause } from '@/lib/background-gate';
import { lockDocumentScroll } from '@/lib/body-scroll-lock';
import { PersonName } from '@/components/app/person/PersonName';
import { fetchSantaLeaderboard, submitSantaScore, type SantaScore } from '@/lib/api/santa-leaderboard';
import { WinterSky } from '../WinterSnow';
import { createRunner, type Display } from './runner';
import './santa-dash.css';

function localBest() {
  try { return Number.parseInt(localStorage.getItem('dehub-santa-best') || '0', 10) || 0; }
  catch { return 0; }
}

type NativeWindow = Window & { ReactNativeWebView?: { postMessage: (message: string) => void } };

export default function SantaDash() {
  const { t, i18n } = useTranslation();
  const location = useLocation();
  const navigate = useNavigate();
  const auth = useAuth();
  const player = useRef(auth);
  player.current = auth;
  const native = new URLSearchParams(location.search).get('native') === '1'
    ? (window as NativeWindow).ReactNativeWebView : undefined;
  const dialog = useRef<HTMLDialogElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const runner = useRef<ReturnType<typeof createRunner> | null>(null);
  const [display, setDisplay] = useState<Display>({
    phase: 'ready', score: 0, shield: false, muted: false, saved: false, seconds: 0,
  });
  const [best, setBest] = useState(localBest);
  const [record, setRecord] = useState(false);
  const [board, setBoard] = useState<SantaScore[]>([]);
  const { phase, score, shield, muted, saved, seconds } = display;
  const ready = phase === 'ready';
  const paused = phase === 'paused';
  const finished = phase === 'over' || phase === 'won';
  const active = phase === 'flying' || phase === 'countdown';

  const exit = () => {
    if (native) native.postMessage(JSON.stringify({ type: 'santa:exit' }));
    else if (location.state?.fromWinter) navigate(-1);
    else navigate('/', { replace: true });
  };
  const exitRef = useRef(exit);
  exitRef.current = exit;

  useEffect(() => {
    const modal = dialog.current!;
    modal.showModal();
    modal.focus();
    const unlock = lockDocumentScroll('SantaDash');
    const resume = acquireBackgroundPause();
    let high = localBest();
    let request = 0;
    const refresh = () => {
      const id = ++request;
      void fetchSantaLeaderboard(8).then(rows => {
        if (id === request) setBoard(rows);
      });
    };
    const finish = (points: number) => {
      setRecord(points > high);
      if (points > high) {
        high = points;
        setBest(points);
        try { localStorage.setItem('dehub-santa-best', String(points)); } catch { /* Private browsing. */ }
      }
      if (!points) return;
      if (native) {
        native.postMessage(JSON.stringify({ type: 'santa:score', score: points }));
        return;
      }
      const { isAuthenticated, walletAddress, user } = player.current;
      if (!isAuthenticated || !walletAddress) return;
      const username = String(user?.username || user?.displayName || '').trim() || null;
      void submitSantaScore({ walletAddress, username, score: points }).then(improved => {
        if (improved && runner.current) refresh();
      });
    };
    runner.current = createRunner(canvas.current!, location.state?.santaDirection, setDisplay, finish, () => exitRef.current());
    window.addEventListener('santa:saved', refresh);
    native?.postMessage(JSON.stringify({ type: 'santa:ready' }));
    refresh();
    return () => {
      request++;
      window.removeEventListener('santa:saved', refresh);
      runner.current?.dispose();
      runner.current = null;
      modal.close();
      unlock();
      resume();
    };
  }, [location.key, native]);

  const action = paused ? t('ads.resume') : finished ? t('games.gratitude.playAgain') : t('arcadeCard.play');
  const hint = <p className="dash-hint">
    <span className="dash-touch">{t('games.santa.swipe')}</span>
    <span className="dash-keys">{t('games.santa.keys')}</span>
  </p>;

  return createPortal(
    <dialog tabIndex={-1} ref={dialog} aria-label="Santa Dash" className="santa-dash" data-keep-dark dir={i18n.dir()}
      onCancel={event => { event.preventDefault(); exit(); }}>
      <WinterSky />
      <div className="dash-shell">
        <header>
          <div className="dash-tally" aria-live="polite">
            <img src="/santa-gift.png" alt={t('games.santa.gifts')} />{score}
            <span><Trophy aria-label={t('games.santa.best')} size={17} />{Math.max(score, best)}</span>
          </div>
          <div className="dash-tools">
            <button type="button" aria-label={t('editor.video.sound')} aria-pressed={!muted}
              onClick={e => { runner.current?.mute(); e.currentTarget.blur(); }}>
              {muted ? <VolumeX /> : <Volume2 />}
            </button>
            {active && <button type="button" aria-label={t('music.pause')} onClick={() => runner.current?.pause()}><Pause /></button>}
            <button type="button" aria-label={t('common.close')} onClick={exit}><X /></button>
          </div>
        </header>
        <div className="dash-arena" data-show={!ready && !finished} dir="ltr">
          <canvas ref={canvas} role="img" aria-label={t('games.santa.rules')} />
          {phase === 'countdown' && <strong className="dash-count" key={seconds}>{seconds}</strong>}
        </div>
        <footer aria-hidden={ready || finished || paused}>
          {active && <>
            <div className="dash-streak" aria-label={t('games.santa.star')} role="img">
              {[1, 2, 3, 4, 5].map(n => <i key={n} data-lit={shield || n <= score % 5} />)}
              {shield ? <ShieldCheck size={20} /> : <Shield size={20} />}
            </div>
            {saved || shield ? <p role="status">{saved ? t('games.santa.saved') : t('games.santa.protected')}</p> : hint}
          </>}
        </footer>
        {(ready || paused || finished) && (
          <section className="dash-menu" data-start={ready}>
            <div className="dash-content">
              {ready ? (
                <div className="dash-poster" dir="ltr">
                  <h1>Santa <em>Dash</em></h1>
                  <img src="/santa-sleigh.png" alt="" draggable={false} />
                </div>
              ) : (
                <div className="dash-result" role="status">
                  {finished && <img src={phase === 'won' ? '/santa-gift.png' : '/santa-cry.png'} alt="" />}
                  <h2>{paused ? t('listening.paused') : phase === 'won' ? t('games.santa.won') : t('games.santa.crash')}</h2>
                  {finished && <strong>{record ? t('games.santa.record') : t('games.santa.gifts')} · {score}</strong>}
                </div>
              )}
              <div className="dash-instructions">
                {!finished && <>
                  <p>{t('games.santa.rules')}</p>
                  <p className="dash-gold"><ShieldCheck size={20} />{t('games.santa.star')}</p>
                </>}
                <button type="button" className="dash-play" onClick={() => runner.current?.play()}>
                  <Play fill="currentColor" size={20} />{action}
                </button>
                {!finished && hint}
              </div>
              {finished && board.length > 0 && (
                <div className="dash-leaders">
                  <h3>{t('games.santa.leaders')}</h3>
                  <ol>
                    {board.map((row, i) => (
                      <li key={row.wallet_address} data-me={!!auth.walletAddress && row.wallet_address.toLowerCase() === auth.walletAddress.toLowerCase()}>
                        <strong>{i + 1}</strong>
                        <bdi><PersonName address={row.wallet_address} person={row} /></bdi>
                        <span>{row.score}</span>
                      </li>
                    ))}
                  </ol>
                </div>
              )}
              {finished && !native && !auth.isAuthenticated && <small>{t('games.santa.signInForBoard', { defaultValue: 'Sign in to join the leaderboard' })}</small>}
            </div>
          </section>
        )}
      </div>
    </dialog>,
    document.body,
  );
}
