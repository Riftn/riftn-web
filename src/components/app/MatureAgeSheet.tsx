import { lazy, Suspense, useEffect, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { Drawer, DrawerContent, DrawerDescription, DrawerTitle } from '@/components/ui/drawer';
import { Button } from '@/components/ui/button';
import { BirthDateFields } from '@/components/app/BirthDateFields';
import { useAgeCheckStatus } from '@/hooks/use-age-check-status';
import { useSyncedPreference } from '@/contexts/UserPreferencesContext';
import { useIsMobile } from '@/hooks/use-mobile';
import { needsAgeCheck, useMatureContent } from '@/hooks/use-mature-content';
import { ADULT_AGE, ageOn, BIRTH_DATE_PREF, birthFromDraft, birthFromIso, birthToIso, EMPTY_BIRTH, type BirthDate } from '@/lib/birth-date';

const loadSteps = () => import('./age-check/AgeCheckSteps');
const AgeCheckSteps = lazy(loadSteps);

interface MatureAgeSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

/**
 * The step between the mature content switch and mature content: a date of
 * birth that makes the reader 18 or over.
 *
 * A date given at sign-up is shown to confirm, and cannot be edited here: a
 * switch that lets you try another birthday checks nothing. For the same
 * reason a first answer is saved even when it is under 18.
 *
 * The first time, the server also wants to see an adult: the sheet turns into
 * the age check, and mature content comes on when that passes. Someone whose ID
 * is waiting, or was sent back, lands on that at once.
 */
export function MatureAgeSheet({ open, onOpenChange }: MatureAgeSheetProps) {
  const { t } = useTranslation();
  const { turnOnMatureContent, isSaving } = useMatureContent();
  const [savedDate, setSavedDate] = useState<unknown>(undefined);
  const { pushImmediate } = useSyncedPreference<unknown>(BIRTH_DATE_PREF, savedDate, setSavedDate, undefined);
  const [working, setWorking] = useState(false);
  /** The date of birth that still needs the age check. */
  const [unproven, setUnproven] = useState<string | null>(null);
  useEffect(() => { if (open) setUnproven(null); }, [open]);
  const saved = birthFromIso(savedDate);
  const { data: standing, refetch: readStanding } = useAgeCheckStatus(open);
  const known = saved && ageOn(saved) >= ADULT_AGE ? birthToIso(saved) : null;
  const halfway = standing?.status === 'review' || standing?.status === 'rejected';
  useEffect(() => { if (open && known && halfway) setUnproven(known); }, [open, known, halfway]);

  const turnOn = async (iso: string) => {
    try {
      await turnOnMatureContent(iso);
    } catch (error) {
      if (!needsAgeCheck(error)) throw error;
      // Both ready before the sheet changes, so it changes once.
      await Promise.all([loadSteps().catch(() => null), readStanding()]);
      setUnproven(iso);
      return;
    }
    if (unproven) toast.success(t('ageCheck.done', 'Age check passed. Mature content is on.'));
    onOpenChange(false);
  };

  const confirm = async (birth: BirthDate) => {
    setWorking(true);
    try {
      const iso = birthToIso(birth);
      if (!saved) {
        await pushImmediate(iso);
        setSavedDate(iso);
      }
      if (ageOn(birth) < ADULT_AGE) return;
      await turnOn(iso);
    } catch {
      // useMatureContent has said so. The sheet stays for another try.
    } finally {
      setWorking(false);
    }
  };

  return (
    <MatureAgeSheetView
      open={open}
      onOpenChange={onOpenChange}
      saved={saved}
      busy={working || isSaving}
      onConfirm={(birth) => void confirm(birth)}
      onKeepOff={() => onOpenChange(false)}
      ageCheck={unproven && (
        <Suspense fallback={null}>
          <AgeCheckSteps initial={standing} onPassed={() => void turnOn(unproven).catch(() => setUnproven(null))} onClose={() => { void readStanding(); onOpenChange(false); }} />
        </Suspense>
      )}
    />
  );
}

interface MatureAgeSheetViewProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** The date of birth the account already has. */
  saved: BirthDate | null;
  busy?: boolean;
  onConfirm: (birth: BirthDate) => void;
  onKeepOff: () => void;
  /** Takes the place of the date once it is given. */
  ageCheck?: ReactNode;
}

/** What it looks like. Drawer on phone widths, dialog on desktop. */
export function MatureAgeSheetView({ open, onOpenChange, saved, busy = false, onConfirm, onKeepOff, ageCheck }: MatureAgeSheetViewProps) {
  const { t, i18n } = useTranslation();
  const isMobile = useIsMobile();
  const [draft, setDraft] = useState(EMPTY_BIRTH);
  useEffect(() => { if (open) setDraft(EMPTY_BIRTH); }, [open]);

  const birth = saved ?? birthFromDraft(draft);
  const underAge = !!saved && ageOn(saved) < ADULT_AGE;

  const title = ageCheck
    ? t('ageCheck.title', 'Quick age check')
    : underAge
    ? t('matureAge.tooYoungTitle', 'Mature content stays off')
    : saved
    ? t('matureAge.confirmTitle', 'Is this your date of birth?')
    : t('matureAge.title', 'When were you born?');
  const body = underAge
    ? t('matureAge.tooYoung', { defaultValue: 'You need to be {{age}} or older to see mature content.', age: ADULT_AGE })
    : t('matureAge.body', { defaultValue: 'Mature content is only for people {{age}} and over. Your birthday stays private.', age: ADULT_AGE });

  const content = ageCheck || (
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
          <DrawerTitle className={ageCheck ? 'sr-only' : 'px-5 pt-5 text-center text-lg font-semibold text-white'}>{title}</DrawerTitle>
          <DrawerDescription className="sr-only">{body}</DrawerDescription>
          {content}
        </DrawerContent>
      </Drawer>
    );
  }

  return (
    <Dialog open={open} onOpenChange={change}>
      <DialogContent className="max-w-sm border border-white/10 bg-black/40 shadow-2xl backdrop-blur-2xl">
        <DialogTitle className={ageCheck ? 'sr-only' : 'pt-2 text-center text-lg font-semibold text-white'}>{title}</DialogTitle>
        <DialogDescription className="sr-only">{body}</DialogDescription>
        {content}
      </DialogContent>
    </Dialog>
  );
}

export default MatureAgeSheet;
