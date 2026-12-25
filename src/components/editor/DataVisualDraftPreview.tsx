import { useState } from "react";
import { useTranslation } from "react-i18next";
import { useDataVisualDraftPreview, type DataVisualDraft } from "@/lib/editor/useDataVisualDraftPreview";
export function DataVisualDraftPreview({ projectId, value, width, height, background }: { projectId: string; value: DataVisualDraft | null; width: number; height: number; background: string }) {
  const { t } = useTranslation(), [open, setOpen] = useState(false), result = useDataVisualDraftPreview(projectId, value, width, height, background, open);
  return <div className="rounded-lg border border-white/10 p-2"><button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className="min-h-9 w-full text-left text-xs font-medium text-white/75">{t("editor.dataVisual.preview", { defaultValue: "Preview graphic" })} {open ? "−" : "+"}</button>{open && <div aria-busy={result.busy} className="space-y-2">{result.image && <img src={result.image} alt={t("editor.dataVisual.previewAlt", { defaultValue: "Draft chart or table preview" })} className="h-36 w-full rounded-md object-contain" style={{ opacity: result.busy ? 0.5 : 1 }} />}</div>}</div>;
}
