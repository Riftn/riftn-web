/**
 * Loads the engine for dressed overlays, and says which widgets it has taken.
 *
 * Until it has loaded nothing dressed is drawn, so a pack never flashes its
 * plain version first. If it cannot be loaded the plain widgets are drawn:
 * a viewer always gets the creator's overlay.
 */
import { useCallback, useEffect, useMemo, useState } from 'react';
import { isDressed, usesFx, FX_KIND } from '@/lib/live-overlay/fx/kinds';
import type { OverlayWidget } from '@/lib/live-overlay/types';
import type { FxState } from './FxLayer';

type Module = typeof import('./FxLayer');
let loaded: Module | null = null;

export function useFxLayer(widgets: readonly OverlayWidget[] | undefined) {
  const wanted = usesFx(widgets);
  const [mod, setMod] = useState<Module | null>(loaded);
  const [failed, setFailed] = useState(false);
  const [state, setState] = useState<FxState | null>(null);

  useEffect(() => {
    if (!wanted || mod) return;
    let gone = false;
    import('./FxLayer').then(
      (m) => {
        loaded = m;
        if (!gone) setMod(m);
      },
      () => !gone && setFailed(true),
    );
    return () => {
      gone = true;
    };
  }, [wanted, mod]);

  /** True when this widget is not the plain layer's to draw. */
  const takes = useCallback(
    (w: OverlayWidget) => {
      if (w.kind === FX_KIND) return true;
      if (!wanted || failed) return false;
      return state ? state.draws(w) || state.hides(w) : isDressed(w);
    },
    [wanted, failed, state],
  );
  return useMemo(() => ({ Layer: wanted ? mod?.default ?? null : null, state: wanted ? state : null, onState: setState, takes }), [wanted, mod, state, takes]);
}
