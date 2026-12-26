/**
 * State gallery (`?fanbadge=1`, `?fanbadge=sheet`, `?fanbadge=locked`): the
 * fan badge on fixed data, with no sign-in.
 */
import type { FanBadge } from '@/lib/fan-badge';
import { FanBadgeArt } from './FanBadgeArt';
import { FanBadgeEntry } from './FanBadgeEntry';

const SAMPLES: FanBadge[] = [
  { primary: 'red', secondary: 'navy', pattern: 'stripes', country: 'es' },
  { primary: 'black', secondary: 'white', pattern: 'stripes', country: 'tr' },
  { primary: 'yellow', secondary: 'navy', pattern: 'halves', country: 'tr' },
  { primary: 'maroon', secondary: 'sky', pattern: 'hoops', country: 'en' },
  { primary: 'white', secondary: 'red', pattern: 'sash', country: 'pl' },
  { primary: 'green', secondary: 'white', pattern: 'hoops', country: 'sc' },
  { primary: 'sky', secondary: 'white', pattern: 'stripes', country: 'ar' },
  { primary: 'yellow', secondary: 'green', pattern: 'plain', country: 'br' },
];

const ME = '0x7777777777777777777777777777777777777773';

export function FanBadgeGallery({ mode }: { mode: string }) {
  const badge = SAMPLES[1];
  return (
    <div data-fan-badge-gallery className="mb-5 grid max-w-xl gap-4">
      <section data-page-bento className="rounded-3xl border border-white/10 bg-white/[0.04] p-4">
        <h2 className="mb-3 text-xs font-semibold text-zinc-500">Fan badges</h2>
        <div className="flex flex-wrap items-end gap-3">
          {SAMPLES.map((b) => <FanBadgeArt key={`${b.primary}${b.secondary}${b.pattern}${b.country}`} badge={b} size={64} />)}
          <FanBadgeArt badge={badge} size={22} />
        </div>
      </section>
      <section data-page-bento className="grid gap-2 rounded-3xl border border-white/10 bg-white/[0.04] p-4">
        <h2 className="mb-1 text-xs font-semibold text-zinc-500">Menu › Money</h2>
        <FanBadgeEntry demo={{ address: ME, state: { staker: true, badge } }} startOpen={mode === 'sheet'} />
        <FanBadgeEntry demo={{ address: ME, state: { staker: true, badge: null } }} />
        <FanBadgeEntry demo={{ address: ME, state: { staker: false, badge: null } }} startOpen={mode === 'locked'} />
      </section>
    </div>
  );
}
