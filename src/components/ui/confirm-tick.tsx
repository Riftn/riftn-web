import './confirm-tick.css';

const SPARKS = [22, 67, 112, 157, 202, 247, 292, 337];

/**
 * The tick on a button that has been said yes to. `cheer` counts the reader's
 * own taps: each one draws the tick and throws a few sparks, while 0 (they said
 * so on an earlier visit) just shows it. A vote takes a side, so it passes
 * `sparks={false}` and only draws.
 */
export function ConfirmTick({ cheer = 0, sparks = true, className }: { cheer?: number; sparks?: boolean; className?: string }) {
  return (
    <svg key={cheer} className={className} data-confirm-tick data-cheer={cheer > 0 ? '' : undefined} viewBox="0 0 16 16" aria-hidden>
      <path d="M3 8.6 6.4 12 13 4.6" pathLength={1} />
      {cheer > 0 && sparks && SPARKS.map(turn => <line key={turn} x1="8" y1="-1" x2="8" y2="-14" pathLength={1} transform={`rotate(${turn} 8 8)`} />)}
    </svg>
  );
}
