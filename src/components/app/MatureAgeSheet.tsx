import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { Drawer, DrawerContent, DrawerDescription, DrawerTitle } from '@/components/ui/drawer';
import { Button } from '@/components/ui/button';
import { BirthDateFields } from '@/components/app/BirthDateFields';
import { useSyncedPreference } from '@/contexts/UserPreferencesContext';
import { useIsMobile } from '@/hooks/use-mobile';
import { useMatureContent } from '@/hooks/use-mature-content';
import { ADULT_AGE, ageOn, BIRTH_DATE_PREF, birthFromDraft, birthFromIso, birthToIso, EMPTY_BIRTH, type BirthDate } from '@/lib/birth-date';

interface MatureAgeSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** They had mature content on before this was asked for. */
  returning?: boolean;
  /** The question was answered, whichever way. */
  onAnswered?: () => void;
}

/**
 * The step between the mature content switch and mature content: a date of
 * birth that makes the reader 18 or over.
 *
 * A date given at sign-up is shown to confirm, and cannot be edited here: a
 * switch that lets you try another birthday checks nothing. For the same
 * reason a first answer is saved even when it is under 18.
 */
export function MatureAgeSheet({ open, onOpenChange, returning = false, onAnswered }: MatureAgeSheetProps) {
  const { turnOnMatureContent, turnOffMatureContent, isSaving } = useMatureContent();
  const [savedDate, setSavedDate] = useState<unknown>(undefined);
  const { pushImmediate } = useSyncedPreference<unknown>(BIRTH_DATE_PREF, savedDate, setSavedDate, undefined);
  const [working, setWorking] = useState(false);
  const saved = birthFromIso(savedDate);

  const confirm = async (birth: BirthDate) => {
    setWorking(true);
    try {
      const iso = birthToIso(birth);
      if (!saved) {
        await pushImmediate(iso);
        setSavedDate(iso);
      }
      if (ageOn(birth) < ADULT_AGE) return;
      await turnOnMatureContent(iso);
      onAnswered?.();
      onOpenChange(false);
    } catch {
      // useMatureContent has said so. The sheet stays for another try.
    } finally {
      setWorking(false);
    }
  };

  const keepOff = () => {
    if (returning) turnOffMatureContent();
    onAnswered?.();
    onOpenChange(false);
  };

  return (
    <MatureAgeSheetView
      open={open}
      onOpenChange={onOpenChange}
      saved={saved}
      returning={returning}
      busy={working || isSaving}
      onConfirm={(birth) => void confirm(birth)}
      onKeepOff={keepOff}
    />
  );
}

interface MatureAgeSheetViewProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** The date of birth the account already has. */
  saved: BirthDate | null;
  returning?: boolean;
  busy?: boolean;
  onConfirm: (birth: BirthDate) => void;
  onKeepOff: () => void;
}

/** What it looks like. Drawer on phone widths, dialog on desktop. */
export function MatureAgeSheetView({ open, onOpenChange, saved, returning = false, busy = false, onConfirm, onKeepOff }: MatureAgeSheetViewProps) {
  const { t, i18n } = useTranslation();
  const isMobile = useIsMobile();
  const [draft, setDraft] = useState(EMPTY_BIRTH);
  useEffect(() => { if (open) setDraft(EMPTY_BIRTH); }, [open]);

  const birth = saved ?? birthFromDraft(draft);
  const underAge = !!saved && ageOn(saved) < ADULT_AGE;

  const title = underAge
    ? t('matureAge.tooYoungTitle', 'Mature content stays off')
    : saved
    ? t('matureAge.confirmTitle', 'Is this your date of birth?')
    : t('matureAge.title', 'When were you born?');
  const body = underAge
    ? t('matureAge.tooYoung', { defaultValue: 'You need to be {{age}} or older to see mature content.', age: ADULT_AGE })
    : returning
    ? t('matureAge.returning', { defaultValue: 'Mature content is only for people {{age}} and over. Confirm your age to keep seeing it.', age: ADULT_AGE })
    : t('matureAge.body', { defaultValue: 'Mature content is only for people {{age}} and over. Your birthday stays private.', age: ADULT_AGE });

  const content = (
    <div data-mature-age className="flex flex-col gap-5 px-5 pb-6 pt-2">
      <p className="text-center text-sm text-zinc-400" role={underAge ? 'alert' : undefined}>{body}</p>
      {saved ? (
        <p className="text-center text-xl font-semibold text-white">
          {new Date(saved.y, saved.m - 1, saved.d).toLocaleDateString(i18n.language || undefined, { day: 'numeric', month: 'long', year: 'numeric' })}
        </p>
      ) : (
        <BirthDateFields idPrefix="mature-birth" value={draft} onChange={setDraft} disabled={busy} />
      )}
      <div className="flex w-full flex-col gap-2">
        {!underAge && (
          <Button size="lg" className="w-full rounded-[10px]" loading={busy} disabled={!birth || busy} onClick={() => birth && onConfirm(birth)}>
            {t('matureAge.confirm', 'Show mature content')}
          </Button>
        )}
        <Button variant="ghost" className="w-full rounded-[10px]" disabled={busy} onClick={onKeepOff}>
          {underAge ? t('common.close', 'Close') : t('matureAge.keepOff', 'Keep it off')}
        </Button>
      </div>
    </div>
  );

  const change = (next: boolean) => { if (!busy) onOpenChange(next); };

  if (isMobile) {
    return (
      <Drawer open={open} onOpenChange={change}>
        <DrawerContent glass>
          <DrawerTitle className="px-5 pt-5 text-center text-lg font-semibold text-white">{title}</DrawerTitle>
          <DrawerDescription className="sr-only">{body}</DrawerDescription>
          {content}
        </DrawerContent>
      </Drawer>
    );
  }

  return (
    <Dialog open={open} onOpenChange={change}>
      <DialogContent className="max-w-sm border border-white/10 bg-black/40 shadow-2xl backdrop-blur-2xl">
        <DialogTitle className="pt-2 text-center text-lg font-semibold text-white">{title}</DialogTitle>
        <DialogDescription className="sr-only">{body}</DialogDescription>
        {content}
      </DialogContent>
    </Dialog>
  );
}

export default MatureAgeSheet;
