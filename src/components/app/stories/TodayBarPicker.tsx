import { useTranslation } from 'react-i18next';
import { Check, Eye, EyeOff, Image as ImageIcon } from 'lucide-react';
import { Drawer, DrawerContent, DrawerHeader, DrawerTitle } from '@/components/ui/drawer';
import { MessageMenu, type MessageMenuAction } from '@/components/app/chat/MessageMenu';
import { setActivityBarHidden, useActivityShelfPreferences } from '@/lib/activity-shelf-preferences';
import { selectCreateBackground, selectTodayBackground, setTodayBarHidden, todayBackgrounds } from '@/lib/today-bar';

/** Where the options opened: at the mouse (small menu) or from a finger (sheet). */
export type TodayPickerRequest = { point: { x: number; y: number } | null };

type Props = { index: number; onClose: () => void; icon?: boolean };

/** Every background to pick from, shared by the menu and the sheet. */
function Backgrounds({ index, onClose, icon = false }: Props) {
  const { t } = useTranslation();
  const select = icon ? selectCreateBackground : selectTodayBackground;
  return (
    <div className="grid grid-cols-2 gap-2 overflow-y-auto overscroll-contain p-1" data-vaul-no-drag data-drawer-pull>
      <button type="button" aria-pressed={index < 0} className="min-h-12 rounded-xl border border-current px-3 text-left text-sm font-semibold"
        onClick={() => { select(-1); onClose(); }}>
        {t('stories.looks.none', 'Original')}
      </button>
      {todayBackgrounds.map((option, i) => (
        <button type="button" key={option.id} aria-pressed={index === i} data-today-choice
          style={{ backgroundImage: 'url(/today-bar/v3/' + option.id + '-tile.webp)' }}
          onClick={() => { select(i); onClose(); }}>
          <span>{t('stories.ask.backgrounds.' + option.id, option.label)}</span>
          {index === i && <Check size={16} aria-hidden />}
        </button>
      ))}
    </div>
  );
}

/** The options themselves. The activity bar can always be brought back from here. */
function useBarActions({ index, icon = false }: Pick<Props, 'index' | 'icon'>) {
  const { t } = useTranslation();
  const { hidden } = useActivityShelfPreferences();
  const title = icon ? t('stories.backdrop', 'Background') : t('stories.ask.appearance', 'Bar background');
  const activity: MessageMenuAction = {
    key: 'activity-bar',
    label: hidden ? t('stories.activity.showBar', 'Show activity bar') : t('stories.activity.hideBar', 'Hide activity bar'),
    icon: hidden ? <Eye /> : <EyeOff />,
    onSelect: () => setActivityBarHidden(!hidden),
  };
  const background: MessageMenuAction = {
    key: 'background',
    label: title,
    icon: <ImageIcon />,
    onSelect: () => {},
    panel: { title, render: close => <Backgrounds icon={icon} index={index} onClose={close} /> },
  };
  const hide: MessageMenuAction = {
    key: 'hide-today',
    label: t('stories.ask.hide', 'Hide What’s on today?'),
    icon: <EyeOff />,
    onSelect: () => setTodayBarHidden(true),
  };
  // Original stays plain until someone swipes the bar to a background.
  const themed = icon || index >= 0;
  return { title: themed ? title : t('stories.ask.prompt', "What's on today?"), themed, activity, background, hide };
}

function TodayBarMenu({ point, ...props }: Props & TodayPickerRequest) {
  const { t } = useTranslation();
  const { themed, activity, background, hide } = useBarActions(props);
  const actions = [activity, ...(themed ? [background] : []), ...(props.icon ? [] : [hide])];
  return <MessageMenu point={point} onClose={props.onClose} quickReactions={null} actions={actions}
    label={t('stories.activity.options', 'Activity options')} />;
}

function TodayBarSheet(props: Props) {
  const { onClose, icon } = props;
  const { title, themed, activity, hide } = useBarActions(props);
  return (
    <Drawer open onOpenChange={value => { if (!value) onClose(); }}>
      <DrawerContent column glass className="max-h-[80dvh] px-4 pb-5">
        <DrawerHeader className="px-0 py-3 pr-10 text-left">
          <DrawerTitle>{title}</DrawerTitle>
        </DrawerHeader>
        {themed && <Backgrounds {...props} />}
        {(icon ? [activity] : [activity, hide]).map((action, i) => (
          <button key={action.key} type="button" className={'flex items-center gap-3 px-1 pb-2 text-sm [&>svg]:h-[18px] [&>svg]:w-[18px] ' + (i ? 'pt-2' : 'pt-4')}
            onClick={() => { onClose(); action.onSelect(); }}>
            {action.icon}
            {action.label}
          </button>
        ))}
      </DrawerContent>
    </Drawer>
  );
}

/** `request` stays null once closed, so the small menu can animate out. */
export default function TodayBarPicker({ request, mouse, ...props }: Props & { request: TodayPickerRequest | null; mouse: boolean }) {
  if (mouse) return <TodayBarMenu point={request?.point ?? null} {...props} />;
  return request ? <TodayBarSheet {...props} /> : null;
}
