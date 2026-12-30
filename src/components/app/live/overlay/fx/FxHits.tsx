/**
 * The parts of a dressed widget a viewer can touch: a poll's answers and the
 * people in a ranking. Real buttons, laid exactly over what the canvas drew.
 */
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { OverlayWidget } from '@/lib/live-overlay/types';
import type { PictureRect } from '@/lib/live-overlay/layout';
import { POLL_ID } from '@/lib/live-overlay/fx/stage';
import { newWidget } from '@/lib/live-overlay/registry';
import { personName } from '@/lib/person-name';
import type { RoomUser } from '@/lib/live-overlay/fx/feed';
import type { PollState } from '../poll';
import type { FxState } from './FxLayer';

interface Props {
  state: FxState;
  widgets: OverlayWidget[];
  place: (w: OverlayWidget) => PictureRect;
  /** The in-app overlay is this surface's to draw. With it burned in, only the poll is touched here. */
  inApp: boolean;
  polls: Omit<PollState, 'interactive'>;
  onPerson?: (user: RoomUser) => void;
}

const PROBLEM = { signIn: 'signIn', deviceUsed: 'deviceUsed', deviceRequired: 'deviceRequired', failed: 'failed' } as const;

export function FxHits({ state, widgets, place, inApp, polls, onPerson }: Props) {
  const { t } = useTranslation();
  const { stage } = state;
  // Rankings move as gifts land, so the boxes are taken again every second.
  const [, tick] = useState(0);
  useEffect(() => {
    const id = window.setInterval(() => tick((n) => n + 1), 1000);
    return () => window.clearInterval(id);
  }, []);
  const poll = stage.livePoll;
  const all = widgets.filter((w) => w.enabled);
  if (poll && !all.some((w) => w.kind === 'poll')) all.push({ ...newWidget('poll', []), id: POLL_ID });
  const open = !!poll && !poll.closed && Date.parse(poll.endsAt) > Date.now();
  const canVote = open && polls.myVote == null && !!polls.vote && !polls.voting && polls.problem !== 'deviceUsed';

  return (
    <>
      {all.map((w) => {
        if (w.kind !== 'poll' && (!inApp || !onPerson)) return null;
        const at = place(w);
        const hits = stage.hits(w, { x: 0, y: 0, w: at.width, h: at.height });
        if (!hits.length) return null;
        return (
          <div key={w.id} data-fx-hits={w.kind} style={{ position: 'absolute', left: at.left, top: at.top, width: at.width, height: at.height }}>
            {hits.map((hit, i) => {
              const box = { left: hit.box.x, top: hit.box.y, width: hit.box.w, height: hit.box.h };
              if (hit.vote !== undefined && poll) {
                return (
                  <button
                    key={i}
                    type="button"
                    data-fx-hit
                    style={box}
                    disabled={!canVote}
                    aria-pressed={polls.myVote === hit.vote}
                    aria-label={t('liveOverlay.poll.voteFor', { option: poll.options[hit.vote]?.text ?? '' })}
                    onClick={() => polls.vote?.(hit.vote!)}
                  />
                );
              }
              return hit.user && onPerson ? <button key={i} type="button" data-fx-hit style={box} aria-label={personName(hit.user)} onClick={() => onPerson(hit.user!)} /> : null;
            })}
            {w.kind === 'poll' && polls.problem && (
              <p role="status" data-fx-problem>
                {t(`liveOverlay.poll.${PROBLEM[polls.problem]}`)}
              </p>
            )}
          </div>
        );
      })}
    </>
  );
}
