import { PenControls } from "../PenControls";
import type { PenSettings } from "@/lib/editor/freehand";
/**
 * Elements — ready-made shapes, lines, arrows, frames, speech bubbles, badges
 * and stickers. Click one to drop it on the page as a new layer at the
 * playhead; it is then moved, resized and styled like any other layer.
 */
import { useTranslation } from 'react-i18next';
import PenLine from "@/components/ui/cut-icons/edit";

import { cn } from '@/lib/utils';
import { useEditorUiStore } from '@/store/editorUiStore';
import { useEditorStore } from '@/store/editorStore';
import { PanelHeading } from './DesignPanel';
import { ELEMENT_CATEGORIES, elementPresetPatch, elementPresetsIn, elementPreview, type ElementCategory, type ElementName, type ElementPreset } from '@/lib/editor/elementPresets';

function PresetIcon({ preset }: { preset: ElementPreset }) {
  return (
    <svg viewBox="-20 -20 40 40" className="h-8 w-8" aria-hidden>
      {elementPreview(preset).map((part, index) => (
        <path
          key={index}
          d={part.d}
          fill={part.fill ?? 'none'}
          fillOpacity={part.fillOpacity}
          stroke={part.stroke ?? 'none'}
          strokeWidth={part.stroke ? part.width : undefined}
          strokeDasharray={part.dash?.join(' ')}
          strokeLinecap={part.cap}
          strokeLinejoin={part.join}
        />
      ))}
    </svg>
  );
}

export function ElementsPanel() {
  const { t } = useTranslation();
  const addShapeClip = useEditorStore((s) => s.addShapeClip);
  const draw = useEditorUiStore((s) => s.draw);
  const setDraw = useEditorUiStore((s) => s.setDraw);
  const lastPen = useEditorUiStore(s => s.lastPen);
  const pen = draw ?? lastPen;
  const updatePen = (value: PenSettings | null) => { useEditorStore.getState().setIsPlaying(false); setDraw(value); };
  const categories: Record<ElementCategory, string> = {
    shapes: t('editor.elements.shapes'),
    lines: t('editor.elements.category.lines'),
    arrows: t('editor.elements.category.arrows'),
    frames: t('editor.elements.category.frames'),
    bubbles: t('editor.elements.category.bubbles'),
    badges: t('editor.elements.category.badges'),
    stickers: t('editor.elements.category.stickers'),
  };
  const names: Record<ElementName, string> = {
    rectangle: t('editor.elements.preset.rectangle'),
    circle: t('editor.elements.preset.circle'),
    triangle: t('editor.elements.preset.triangle'),
    diamond: t('editor.elements.preset.diamond'),
    polygon: t('editor.elements.preset.polygon'),
    star: t('editor.elements.preset.star'),
    heart: t('editor.elements.preset.heart'),
    cross: t('editor.elements.preset.cross'),
    line: t('editor.elements.preset.line'),
    connector: t('editor.elements.preset.connector'),
    arrow: t('editor.elements.preset.arrow'),
    frame: t('editor.elements.preset.frame'),
    speechBubble: t('editor.elements.preset.speechBubble'),
    burst: t('editor.elements.preset.burst'),
    seal: t('editor.elements.preset.seal'),
    ribbon: t('editor.elements.preset.ribbon'),
    sticker: t('editor.elements.preset.sticker'),
  };
  const insert = (preset: ElementPreset) => {
    const { settings } = useEditorStore.getState();
    addShapeClip(preset.shape, elementPresetPatch(preset, settings.width, settings.height));
    window.dispatchEvent(new Event('editor:open-inspector'));
  };

  return (
    <div className="h-full overflow-y-auto p-3">
      <p className="mb-3 px-0.5 text-[10px] leading-relaxed text-white/40">{t('editor.elements.hint')}</p>
      {ELEMENT_CATEGORIES.map((category, index) => (
        <section key={category} className={index ? 'mt-5' : undefined}>
          <PanelHeading>{categories[category]}</PanelHeading>
          <div className="grid grid-cols-5 gap-1.5">
            {elementPresetsIn(category).map((preset) => (
              <button
                key={preset.id}
                type="button"
                title={names[preset.name]}
                aria-label={names[preset.name]}
                onClick={() => insert(preset)}
                className="flex aspect-square items-center justify-center rounded-lg border border-white/10 bg-white/[0.03] text-white/80 transition hover:border-white/30 hover:bg-white/10 hover:text-white"
              >
                <PresetIcon preset={preset} />
              </button>
            ))}
          </div>
        </section>
      ))}

      <PanelHeading className="mt-5">{t('editor.draw.heading')}</PanelHeading>
      <div className="space-y-3 rounded-xl border border-white/10 bg-white/[0.04] p-3">
        <button
          type="button"
          aria-pressed={!!draw}
          onClick={() => updatePen(draw ? null : pen)}
          className={cn(
            'flex h-9 w-full items-center justify-center gap-2 rounded-lg text-[12px] font-semibold transition',
            draw ? 'bg-white text-black' : 'border border-white/20 text-white hover:bg-white/10',
          )}
        >
          <PenLine className="h-4 w-4" /> {draw ? t('editor.draw.stop') : t('editor.draw.start')}
        </button>
        <PenControls value={pen} onChange={updatePen} />
        <p className="text-[10px] leading-relaxed text-white/40">{t('editor.draw.hint')}</p>
      </div>
    </div>
  );
}
