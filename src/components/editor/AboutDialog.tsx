import { useTranslation as _useCopy } from 'react-i18next';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";

interface Props {
  open: boolean;
  onOpenChange: (v: boolean) => void;
}

export function AboutDialog({ open, onOpenChange }: Props) {
  const { t: _copy } = _useCopy();
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="border-white/10 bg-black/80 text-white backdrop-blur-[24px] sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{_copy("copy.cf3ad1573bd1", { defaultValue: "About the editor" })}</DialogTitle>
          <DialogDescription className="sr-only">{_copy("copy.8ffc61077997", { defaultValue: "An in-browser, WebCodecs-powered video editor built into Riftn." })}</DialogDescription>
        </DialogHeader>
        <div className="space-y-3 text-sm text-white/80">
          <p>{_copy("copy.0d6178e3c2cf", { defaultValue: "Nothing leaves your browser until you post." })}</p>
          <div className="text-xs text-white/70">
            <p>{_copy("copy.5abca84ba535", { defaultValue: "Editor architecture inspired by" })}{" "}
              <a
                href="https://github.com/OpenCut-app/OpenCut"
                target="_blank"
                rel="noopener noreferrer"
                className="text-white underline-offset-2 hover:underline"
              >{_copy("copy.b751c9aea6a3", { defaultValue: "OpenCut" })}</a>{" "}{_copy("copy.6879405851e7", { defaultValue: "(MIT). All rendering, muxing and UI code is our own implementation." })}</p>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
