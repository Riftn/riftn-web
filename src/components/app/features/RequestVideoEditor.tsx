import { useEffect, useRef } from "react";
import { useTranslation } from "react-i18next";
import { MAX_FEATURE_ATTACHMENT_BYTES } from "@/lib/feature-attachments";
import html from "./request-video.html?raw";

export function RequestVideoEditor({ file, onClose, onSave }: {
  file: File;
  onClose: () => void;
  onSave: (file: File) => void;
}) {
  const { t } = useTranslation();
  const dialog = useRef<HTMLDialogElement>(null);
  const frame = useRef<HTMLIFrameElement>(null);
  const labels = {
    cancel: t("common.cancel", "Cancel"), title: t("upload.editVideo", "Edit video"),
    save: t("common.save", "Save"), from: t("editor.start", "Start"), to: t("editor.end", "End"),
    sound: t("common.mute", "Mute"), original: t("editor.original", "Original"),
    crop: t("features.crop", "Crop"), play: t("common.play", "Play"),
    error: t("features.videoEditFailed", "Could not export this video. Cancel to keep the original.")
  };
  useEffect(() => {
    dialog.current?.showModal();
    function receive(event: MessageEvent) {
      if (!frame.current || event.source !== frame.current.contentWindow) return;
      if (event.data?.cancel) return onClose();
      const blob = event.data?.file;
      if (!(blob instanceof Blob) || !blob.size || blob.size > MAX_FEATURE_ATTACHMENT_BYTES ||
          !["video/mp4", "video/webm"].includes(blob.type)) return;
      onSave(new File([blob], "clip." + blob.type.slice(6), { type: blob.type }));
    }
    window.addEventListener("message", receive);
    return () => window.removeEventListener("message", receive);
  }, [onClose, onSave]);
  return (
    <dialog ref={dialog} onCancel={onClose} aria-label={labels.title}
      className="m-auto bg-black p-0 rounded-2xl backdrop:bg-black/80">
      <iframe title={labels.title} ref={frame} sandbox="allow-scripts"
        className="block w-[min(94vw,640px)] h-[90dvh] border-0"
        srcDoc={html} onLoad={() => frame.current?.contentWindow?.postMessage({ file, labels }, "*")} />
    </dialog>
  );
}
