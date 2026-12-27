import { useTranslation } from "react-i18next";
import { DOCUMENT_IMAGE_PROFILES, type DocumentImageProfile } from "@/lib/editor/documentImageProfile";
export function DocumentImageQualityControls({ value, onChange }: { value: DocumentImageProfile; onChange: (value: DocumentImageProfile) => void }) {
  const { t } = useTranslation();
  return <div className="space-y-2 border-t border-white/10 py-3"><p className="text-xs text-white/65">{t("editor.export.documentImageQuality", { defaultValue: "Page image detail" })}</p><div className="flex flex-wrap gap-2">{DOCUMENT_IMAGE_PROFILES.map(profile => <button key={profile.id} type="button" aria-pressed={value === profile.id} onClick={() => onChange(profile.id)} className={`min-h-9 rounded-lg border px-3 text-xs text-white/75 ${value === profile.id ? "border-white/60 bg-white/15 text-white" : "border-white/20"}`}>{t(`editor.export.documentProfile.${profile.id}`, { defaultValue: profile.label })}</button>)}</div></div>;
}
