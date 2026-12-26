import { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Drawer, DrawerContent, DrawerHeader, DrawerTitle } from '@/components/ui/drawer';
import { LiveShelfTile } from '@/pages/app/LiveShelf';
import { useOtherLives } from '@/hooks/use-other-lives';
import { openDuo, warmDuoRoom } from '@/lib/live/duo';

/** Which live to put next to the one on screen. */
export default function LiveDuoPicker({ current, open, onOpenChange }: { current: string; open: boolean; onOpenChange: (open: boolean) => void }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { lives } = useOtherLives([current]);
  useEffect(() => { if (open) void warmDuoRoom().catch(() => undefined); }, [open]);
  return (
    <Drawer open={open} onOpenChange={onOpenChange}>
      <DrawerContent column glass hideHandle={false} className="px-4 pb-6">
        <DrawerHeader className="shrink-0 px-0 pb-3 pt-2">
          <DrawerTitle className="text-lg text-white">{t('live.duoPick', { defaultValue: 'Pick a second live' })}</DrawerTitle>
        </DrawerHeader>
        <div data-drawer-scroll className="grid min-h-0 flex-auto grid-cols-2 gap-3 overflow-y-auto [touch-action:pan-y] md:grid-cols-3">
          {lives.map((item) => (
            <LiveShelfTile key={item.id} item={item} className="aspect-video"
              onPick={() => { onOpenChange(false); void openDuo(navigate, item.streamId ?? item.id); }} />
          ))}
        </div>
      </DrawerContent>
    </Drawer>
  );
}
