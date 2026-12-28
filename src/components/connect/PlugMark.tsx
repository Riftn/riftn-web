import { Plug } from 'lucide-react';
import { CONNECT_MARKS } from '@/components/connect/connect-marks';
import type { ConnectAppId } from '@/lib/connect-apps';

const COLOUR: Partial<Record<ConnectAppId | 'riftn', string>> = { claude: '#D97757', vscode: '#2f9cf0' };

/** An app's own mark, or a plug for one Riftn doesn't know. */
export function PlugMark({ of, size = 26 }: { of?: ConnectAppId | 'riftn'; size?: number }) {
  if (!of) return <Plug aria-hidden="true" className="shrink-0" style={{ width: size, height: size }} />;
  const fill = COLOUR[of] ?? 'currentColor';
  return (
    <svg width={size} height={size} viewBox={of === 'riftn' ? '351 223 1210 1210' : '0 0 24 24'} aria-hidden="true" className="shrink-0" style={{ fill }}>
      {CONNECT_MARKS[of].map((d, i) => <path key={i} d={d} fillRule="evenodd" style={{ fill }} />)}
    </svg>
  );
}

/** The Riftn mark on a solid tile, in the page's own ink. */
export function RiftnTile({ size }: { size: number }) {
  return (
    <span className="grid shrink-0 place-items-center" style={{ width: size, height: size, borderRadius: size / 4, background: 'currentColor' }}>
      <span className="[filter:invert(1)]"><PlugMark of="riftn" size={size * 0.66} /></span>
    </span>
  );
}
