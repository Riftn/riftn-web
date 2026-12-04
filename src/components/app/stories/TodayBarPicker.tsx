import { useTranslation } from 'react-i18next';
import { Check, EyeOff } from 'lucide-react';
import { Drawer, DrawerContent, DrawerHeader, DrawerTitle } from '@/components/ui/drawer';
import { selectTodayBackground, setTodayBarHidden, todayBackgrounds } from '@/lib/today-bar';

export default function TodayBarPicker({ index, onClose }: { index: number; onClose: () => void }) {
  const { t } = useTranslation();
  return (
    <Drawer open onOpenChange={value => { if (!value) onClose(); }}>
      <DrawerContent column glass className="max-h-[80dvh] px-4 pb-5">
        <DrawerHeader className="px-0 py-3 pr-10 text-left">
          <DrawerTitle>{index < 0 ? t('stories.ask.prompt', "What's on today?") : t('stories.ask.appearance', 'Bar background')}</DrawerTitle>
        </DrawerHeader>
        {index >= 0 && (
          <div className="grid grid-cols-2 gap-2 overflow-y-auto overscroll-contain p-1" data-vaul-no-drag data-drawer-pull>
            <button type="button" className="rounded-xl border border-current px-3 text-left text-sm font-semibold"
              onClick={() => { selectTodayBackground(-1); onClose(); }}>
              {t('stories.looks.none', 'Original')}
            </button>
            {todayBackgrounds.map((option, i) => (
              <button type="button" key={option.id} aria-pressed={index === i} data-today-choice
                style={{ backgroundImage: 'url(/today-bar/v2/' + option.id + '-still.webp?rev=3)' }}
                onClick={() => { selectTodayBackground(i); onClose(); }}>
                <span>{t('stories.ask.backgrounds.' + option.id, option.label)}</span>
                {index === i && <Check size={16} aria-hidden />}
              </button>
            ))}
          </div>
        )}
        <button type="button" className="flex items-center gap-3 px-1 pt-4 pb-2 text-sm" onClick={() => {
          onClose();
          setTodayBarHidden(true);
        }}>
          <EyeOff size={18} />
          {t('stories.ask.hide', 'Hide What’s on today?')}
        </button>
      </DrawerContent>
    </Drawer>
  );
}
