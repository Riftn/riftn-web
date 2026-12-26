import { useTranslation } from "react-i18next";
import { matchesTextEffect, TEXT_EFFECTS, TEXT_EFFECT_NAMES, type TextEffect } from "@/lib/editor/textEffects";
import type { TextClip } from "@/lib/editor/types";
export function SelectedTextEffectsControls({ clips, disabled, onApply }: { clips: TextClip[]; disabled: boolean; onApply: (operation: { kind: "effect"; value: TextEffect }) => void }) {
  const { t } = useTranslation();
  return <details className="border-t border-white/10 py-2"><summary className="cursor-pointer text-xs font-medium text-white/75">{t("editor.textSelection.effects", { defaultValue: "Text effects for selection" })}</summary><div className="mt-3 space-y-2"><div className="grid grid-cols-3 gap-2">{TEXT_EFFECTS.map(effect => { const active = clips.length > 0 && clips.every(clip => matchesTextEffect(clip, effect)); return <button type="button" key={effect} aria-pressed={active} disabled={disabled} onClick={() => onApply({ kind: "effect", value: effect })} className={`min-h-10 rounded-lg border px-2 text-xs text-white/75 disabled:opacity-35 ${active ? "border-white/60 bg-white/15 text-white" : "border-white/20"}`}>{t(`editor.textEffects.${effect}`, { defaultValue: TEXT_EFFECT_NAMES[effect] })}</button>; })}</div></div></details>;
}
