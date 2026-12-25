import { useState } from "react";
import { useTranslation } from "react-i18next";
import { useTextCompositionPreview, type CompositionContent } from "@/lib/editor/useTextCompositionPreview";
export function TextCompositionPreview({ projectId, preset, value, width, height, background }: { projectId: string; preset: import("@/lib/editor/textCompositions").TextCompositionId; value: CompositionContent | null; width: number; height: number; background: string }) {
  const { t } = useTranslation(), [open, setOpen] = useState(false), result = useTextCompositionPreview(projectId, preset, value, width, height, background, open);
  return <div className="rounded-lg border border-white/10 p-2"><button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className="min-h-9 w-full text-left text-xs font-medium text-white/75">{t("editor.compositions.preview", { defaultValue: "Preview selected combination" })} {open ? "−" : "+"}</button>{open && <div aria-busy={result.busy} className="space-y-2">{result.image && <img src={result.image} alt={t("editor.compositions.previewAlt", { defaultValue: "Draft typography layout preview" })} className="h-36 w-full rounded-md object-contain" style={{ opacity: result.busy ? 0.5 : 1 }} />}</div>}</div>;
}
