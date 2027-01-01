/** A follow and a goal, wearing the pack, coming and going the way it does. */
import { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { FrameClock, PictureStore, loadOverlayFonts, prefersReduced, webHost } from '@/lib/live-overlay/fx-web';
import { paintNotice } from '@/lib/live-overlay/fx/alerts';
import { baseFace, resolve, type CreatorPack, type OwnFont } from '@/lib/live-overlay/fx/config';
import { Kit } from '@/lib/live-overlay/fx/kit';
import { PACKS, PACK_IDS } from '@/lib/live-overlay/fx/packs';
import { clamp01 } from '@/lib/live-overlay/fx/pen';
import { paintGoal } from '@/lib/live-overlay/fx/widgets';
import { Surface } from '../../overlay/fx/Surface';

const LOOP_MS = 5200;
const HOLD_MS = 3300;

/** One clock and one set of loaded pictures for every preview in a panel. */
export function usePreviewKit() {
  const { t } = useTranslation();
  const [clock] = useState(() => new FrameClock());
  const [kit, setKit] = useState<Kit | null>(null);
  useEffect(() => {
    const pictures = new PictureStore();
    setKit(new Kit(webHost({ t: (k, o) => String(t(k, o as never)), pictures })));
    return () => pictures.close();
  }, [t]);
  return { clock, kit };
}

export function PackPreview({ clock, kit, pack, own, fonts }: { clock: FrameClock; kit: Kit | null; pack: CreatorPack['base']; own?: CreatorPack; fonts?: readonly OwnFont[] }) {
  const { t } = useTranslation();
  const ref = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const o = new ResizeObserver(([e]) => setSize({ w: e.contentRect.width, h: e.contentRect.height }));
    o.observe(el);
    return () => o.disconnect();
  }, []);
  const style = useMemo(() => resolve(PACKS[pack], own?.look ?? {}), [pack, own]);
  useEffect(() => {
    const worn = own?.look.font;
    loadOverlayFonts([baseFace(style.skin.display)], fonts?.filter((f) => worn === `own:${f.id}`));
  }, [style, own, fonts]);
  const start = useRef(performance.now() - PACK_IDS.indexOf(pack) * 170);
  return (
    <div ref={ref} className="aspect-[2/1] w-full overflow-hidden rounded-[10px] bg-[linear-gradient(135deg,#43525c,#4c4038)]">
      {kit && size.w > 0 && (
        <Surface
          clock={clock}
          kind="pack"
          width={size.w}
          height={size.h}
          draw={(p, now) => {
            const { w, h } = size;
            kit.p = p;
            kit.now = now;
            kit.wall = Date.now();
            kit.reduced = kit.still = prefersReduced();
            const round = kit.reduced ? HOLD_MS * 0.6 : (now - start.current) % LOOP_MS;
            const began = now - round;
            const leaving = round > HOLD_MS;
            const at = leaving ? 1 - clamp01((round - HOLD_MS) / style.exitMs) : clamp01(round / style.enterMs);
            const notice = { key: 'x', moment: 'follow' as const, users: [{ displayName: t('liveStudio.fx.sample.a') }], count: 1, holdMs: HOLD_MS };
            if (!leaving || at > 0) paintNotice(kit, style, { x: w * 0.09, y: h * 0.13, w: w * 0.82, h: h * 0.4 }, notice, at, leaving, began);
            paintGoal(kit, style, { x: w * 0.09, y: h * 0.62, w: w * 0.82, h: h * 0.27 }, { title: t('liveStudio.kinds.goal_bar'), value: 640, target: 1000, unit: '', reachedAge: 1e9 });
          }}
        />
      )}
    </div>
  );
}
