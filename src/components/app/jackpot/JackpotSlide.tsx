/**
 * The Christmas Jackpot inside the Stories viewer: the tree with the newest
 * players hanging on it, the whole prize, and the time left to the draw. The
 * draw lands here live, so whoever is watching at midnight sees who won.
 */
import { useEffect } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { JACKPOT_SCENE } from '@/lib/jackpot-shelf';
import { formatTokens, useJackpotCopy, useJackpotStatus } from '@/lib/jackpot';
import { personName } from '@/lib/person-name';
import { tokenLabel } from '@/lib/token-label';
import { timeLeft } from '@/components/app/stories/activity';
import { CardWords } from '@/components/app/stories/CardWords';
import { JackpotMaker } from './JackpotMaker';
import { Confetti, GlassBauble, PersonAvatar, Snowfall, useCountdown } from './JackpotParts';

/** Where the players hang, in % of the picture: the part a phone always shows. */
const SPOTS = [[50, 25], [44, 34], [56, 37], [49, 44], [40, 48], [60, 49], [52, 55]] as const;

export function JackpotSlide({ onReady }: { onReady: () => void }) {
  const { tx, lang } = useJackpotCopy();
  const { isAuthenticated } = useAuth();
  const { data } = useJackpotStatus(isAuthenticated);
  const clock = useCountdown(data?.drawAt, data?.offset ?? 0);
  useEffect(() => {
    const id = window.setTimeout(onReady, 4000);
    return () => window.clearTimeout(id);
  }, [onReady]);

  const winner = data?.result?.winner;
  const drawing = !!data && !winner && (data.status === 'locked' || (data.status === 'open' && clock.left <= 0));
  const prize = data ? formatTokens(data.result?.prize ?? data.pot, lang) : '';
  return (
    <div data-sv-jackpot data-keep-dark data-media-scrim>
      <div data-jp-scene aria-hidden>
        <img src={JACKPOT_SCENE} alt="" draggable={false} onLoad={onReady} onError={onReady} />
        <i data-jp-star />
        {(data?.recent ?? []).slice(0, SPOTS.length).map((person, i) => (
          <span key={person.address} data-jp-bauble style={{ left: `${SPOTS[i][0]}%`, top: `${SPOTS[i][1]}%`, animationDelay: `${i * -0.7}s` }}>
            <PersonAvatar person={person} size={34} />
            <GlassBauble gold={false} index={i} />
          </span>
        ))}
      </div>
      <Snowfall />
      <div data-jp-shade aria-hidden />
      <Confetti run={!!winner} />
      {data && (
        <CardWords kind="jackpot" beside={<JackpotMaker />}
          title={winner ? personName(winner) : (
            <span data-jp-prize style={{ '--len': prize.length } as React.CSSProperties}><span>{prize}</span><em>{tokenLabel()}</em></span>
          )}
          line={winner ? tx('theyWon', { amount: `${prize} ${tokenLabel()}` })
            : drawing ? <span role="status">{tx('drawing')}</span>
            : data.status === 'open' ? <span role="timer" aria-live="off">{tx('drawIn')} {timeLeft(data.drawAt, Date.parse(data.drawAt) - clock.left)}</span> : tx('closed')}>
          {winner && <PersonAvatar person={winner} size={84} ring="#f3c969" />}
        </CardWords>
      )}
    </div>
  );
}
