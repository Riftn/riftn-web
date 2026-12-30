import { useTranslation } from 'react-i18next';
/** Modal wrapper for the SkillsLibrary browser, invoked from the assistant slash menu. */
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { SkillsLibrary } from './SkillsLibrary';

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function SkillsBrowserModal({ open, onOpenChange }: Props) {
  const { t } = useTranslation();
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[85vh] max-w-2xl overflow-y-auto border-white/10">
        <DialogHeader>
          <DialogTitle className="text-white">{t('skills.skillsLibrary')}</DialogTitle>
        </DialogHeader>
        <SkillsLibrary bare />
      </DialogContent>
    </Dialog>
  );
}
