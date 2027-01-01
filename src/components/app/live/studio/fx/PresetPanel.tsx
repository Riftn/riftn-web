/** Whole layouts kept for another day, swapped in with one tap. */
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { PageSection } from '@/components/app/page-kit/PageKit';
import { SETTINGS_FIELD_CLASS } from '@/components/app/settings/SettingsRow';
import { MAX, type LayoutPreset, type StudioFx } from '@/lib/live-overlay/fx/config';
import type { OverlayWidget } from '@/lib/live-overlay/types';
import { TextButton, newId } from './controls';

export function PresetPanel({ fx, widgets, problem, onFx, onUse }: { fx: StudioFx; widgets: OverlayWidget[]; problem: (fx: StudioFx) => string | null; onFx: (fx: StudioFx) => void; onUse: (p: LayoutPreset) => void }) {
  const { t } = useTranslation();
  const [name, setName] = useState('');
  const save = () => {
    if (widgets.length > MAX.presetWidgets) return void toast.error(t('liveStudio.fx.presets.tooMany', { count: MAX.presetWidgets }));
    const next = { ...fx, presets: [...fx.presets, { id: newId(), name: name.trim(), widgets }] };
    const full = problem(next);
    if (full) return void toast.error(full);
    onFx(next);
    setName('');
  };
  return (
    <PageSection title={t('liveStudio.fx.presets.title')}>
      {fx.presets.length > 0 && (
        <ul className="mb-3 divide-y divide-white/10">
          {fx.presets.map((p) => (
            <li key={p.id} className="flex items-center gap-2 py-1">
              <span className="min-w-0 flex-1 truncate text-sm font-medium text-white">{p.name}</span>
              <TextButton label={`${t('liveStudio.fx.presets.use')}: ${p.name}`} onClick={() => onUse(p)}>{t('liveStudio.fx.presets.use')}</TextButton>
              <TextButton label={`${t('common.delete')}: ${p.name}`} onClick={() => onFx({ ...fx, presets: fx.presets.filter((x) => x.id !== p.id) })}>{t('common.delete')}</TextButton>
            </li>
          ))}
        </ul>
      )}
      {fx.presets.length < MAX.presets && (
        <div className="flex gap-2">
          <Input value={name} maxLength={40} aria-label={t('liveStudio.fx.presets.name')} placeholder={t('liveStudio.fx.presets.name')} onChange={(e) => setName(e.target.value)} className={`${SETTINGS_FIELD_CLASS} min-w-0 flex-1`} />
          <Button variant="outline" disabled={!name.trim() || !widgets.length} onClick={save}>
            {t('liveStudio.fx.presets.save')}
          </Button>
        </div>
      )}
    </PageSection>
  );
}
