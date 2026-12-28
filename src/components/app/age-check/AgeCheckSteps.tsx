import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import Camera from '@/components/ui/cut-icons/camera';
import { Button } from '@/components/ui/button';
import {
  getAgeCheck, sendAgeFace, sendAgeId, startAgeFace, withdrawAgeId,
  type AgeCheckStatus, type AgeMove,
} from '@/lib/api/dehub/age-check';
import { FaceCamera, type FacePhotos } from './FaceCamera';

interface AgeCheckStepsProps {
  /** The account just passed, or already had. */
  onPassed: () => void;
  onClose: () => void;
}

type Step =
  | { at: 'loading' } | { at: 'down' } | { at: 'intro'; note?: string }
  | { at: 'camera'; id: string; moves: AgeMove[] } | { at: 'checking' }
  | { at: 'id'; note?: string } | { at: 'review' };

const MAX_BYTES = 12_000_000;

/**
 * Showing you are an adult, inside whatever sheet asks for it: a face check,
 * then a photo ID for anyone it can't pass. Opens where the account left off.
 */
export function AgeCheckSteps({ onPassed, onClose }: AgeCheckStepsProps) {
  const { t } = useTranslation();
  const [step, setStep] = useState<Step>({ at: 'loading' });
  const [busy, setBusy] = useState(false);
  const [faceOpen, setFaceOpen] = useState(true);

  const show = useCallback((s: AgeCheckStatus) => {
    setFaceOpen(s.face.open);
    if (s.status === 'passed') return onPassed();
    if (s.status === 'review') return setStep({ at: 'review' });
    if (s.status === 'rejected') {
      const why = {
        under_age: t('ageCheck.whyUnderAge', 'You need to be 18 or older to see mature content.'),
        unreadable: t('ageCheck.whyUnreadable', 'We could not read your ID. Send a sharper photo with all four corners showing.'),
        no_match: t('ageCheck.whyNoMatch', 'Your selfie did not match the photo on the ID. Send both again.'),
        not_accepted: t('ageCheck.whyNotAccepted', 'We can only take a passport, driving licence or national ID card.'),
      }[s.reason ?? 'not_accepted'];
      return setStep({ at: 'id', note: why });
    }
    setStep(s.face.open ? { at: 'intro' } : { at: 'id' });
  }, [onPassed, t]);

  const load = useCallback(() => {
    setStep({ at: 'loading' });
    getAgeCheck().then(show, () => setStep({ at: 'down' }));
  }, [show]);
  // Once per opening: a new handler from the parent must not restart the check.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(load, []);

  const toId = (note?: string) => setStep({ at: 'id', note });
  const noAnswer = t('ageCheck.noAnswer', 'The face check is not answering. Try again soon, or use your ID.');

  const start = async () => {
    setBusy(true);
    try {
      const { id, moves } = await startAgeFace();
      setStep({ at: 'camera', id, moves });
    } catch {
      // Out of tries, or decided in another tab: the server knows which.
      await getAgeCheck().then(s => (s.status === 'none' && s.face.open ? setStep({ at: 'intro', note: noAnswer }) : show(s)), () => setStep({ at: 'down' }));
    } finally {
      setBusy(false);
    }
  };

  const check = async (id: string, photos: FacePhotos) => {
    setStep({ at: 'checking' });
    try {
      const answer = await sendAgeFace(id, photos);
      if (answer.result === 'passed') return onPassed();
      if (answer.result === 'id_needed') {
        setFaceOpen(false);
        return toId(t('ageCheck.needId', 'We could not tell from your face alone. This happens to plenty of adults. A photo ID settles it.'));
      }
      const note = {
        face: t('ageCheck.retryFace', 'We could not see your face well. Find better light and take off glasses, hats or masks.'),
        live: t('ageCheck.retryLive', 'We need to see you live at the camera, on your own.'),
        moves: t('ageCheck.retryMoves', 'We missed one of the moves. Hold each one until the ring fills.'),
      }[answer.hint];
      const now = await getAgeCheck().catch(() => null);
      setFaceOpen(now?.face.open ?? true);
      setStep(now && !now.face.open ? { at: 'id', note } : { at: 'intro', note });
    } catch {
      setStep({ at: 'intro', note: noAnswer });
    }
  };

  switch (step.at) {
    case 'loading':
    case 'checking':
      return (
        <Panel>
          <Button variant="ghost" loading disabled className="mx-auto">
            {step.at === 'checking' ? t('ageCheck.checkingLong', 'Checking your photos') : t('ageCheck.loading', 'One moment')}
          </Button>
        </Panel>
      );
    case 'down':
      return (
        <Panel text={t('ageCheck.down', 'The age check is not available right now. Try again soon.')}>
          <Button size="lg" className="w-full rounded-[10px]" onClick={load}>{t('ageCheck.tryAgain', 'Try again')}</Button>
        </Panel>
      );
    case 'camera':
      return (
        <Panel>
          <FaceCamera moves={step.moves} onDone={photos => void check(step.id, photos)} onNoCamera={() => toId(t('ageCheck.noCamera', 'We could not use your camera. Allow it in your browser, or use a photo ID.'))} />
          <Button variant="ghost" className="w-full rounded-[10px]" onClick={() => toId()}>{t('ageCheck.useId', 'Use a photo ID instead')}</Button>
        </Panel>
      );
    case 'review':
      return (
        <Panel title={t('ageCheck.reviewTitle', 'We are checking your ID')} text={t('ageCheck.reviewText', 'You will get a notification when it is done. Your photos are deleted right after.')}>
          <Button size="lg" className="w-full rounded-[10px]" onClick={onClose}>{t('ageCheck.ok', 'OK')}</Button>
          <Button variant="ghost" className="w-full rounded-[10px]" loading={busy} onClick={() => {
            setBusy(true);
            withdrawAgeId().then(show, () => setStep({ at: 'down' })).finally(() => setBusy(false));
          }}>{t('ageCheck.withdraw', 'Take back my ID')}</Button>
        </Panel>
      );
    case 'id':
      return <IdStep note={step.note} onSent={show} onFace={faceOpen ? () => setStep({ at: 'intro' }) : undefined} />;
    case 'intro':
      return (
        <Panel
          title={t('ageCheck.title', 'Quick age check')}
          text={t('ageCheck.intro', 'Look at the camera and make two small moves. A computer guesses your age from your face, which takes about ten seconds.')}
          note={step.note}
        >
          <Button size="lg" className="w-full rounded-[10px]" loading={busy} onClick={() => void start()}>
            <Camera />
            {step.note ? t('ageCheck.tryAgain', 'Try again') : t('ageCheck.start', 'Agree and start')}
          </Button>
          <Button variant="ghost" className="w-full rounded-[10px]" disabled={busy} onClick={() => toId()}>{t('ageCheck.useId', 'Use a photo ID instead')}</Button>
          <Small>{t('ageCheck.facePrivacy', 'Your photos are used for this check only and are never saved. We keep just the answer.')}</Small>
        </Panel>
      );
  }
}

function Panel({ title, text, note, children }: { title?: string; text?: string; note?: string; children: ReactNode }) {
  return (
    <div data-age-check className="flex flex-col gap-4 px-5 pb-6 pt-5 text-center md:pt-2">
      {/* Below the sheet's close button on phones. */}
      {note && <p role="status" className="mt-7 rounded-[12px] border border-border bg-foreground/5 px-3 py-3 text-sm text-foreground md:mt-0">{note}</p>}
      {(title || text) && (
        <div className="flex flex-col gap-1.5">
          {title && <h3 className="text-lg font-semibold text-foreground">{title}</h3>}
          {text && <p className="mx-auto max-w-sm text-sm text-muted-foreground">{text}</p>}
        </div>
      )}
      <div className="flex w-full flex-col gap-2">{children}</div>
    </div>
  );
}

const Small = ({ children }: { children: ReactNode }) => <p className="mx-auto max-w-sm pt-1 text-[13px] leading-snug text-muted-foreground">{children}</p>;

function IdStep({ note, onSent, onFace }: { note?: string; onSent: (s: AgeCheckStatus) => void; onFace?: () => void }) {
  const { t } = useTranslation();
  const [front, setFront] = useState<File | null>(null);
  const [selfie, setSelfie] = useState<File | null>(null);
  const [sending, setSending] = useState(false);
  const [problem, setProblem] = useState<string | undefined>(note);

  const pick = (set: (f: File) => void) => (file: File) => {
    if (file.size > MAX_BYTES) return setProblem(t('ageCheck.tooBig', 'That photo is too big. Pick one under 12 MB.'));
    setProblem(undefined);
    set(file);
  };

  const send = async () => {
    if (!front || !selfie) return;
    setSending(true);
    try {
      onSent(await sendAgeId(front, selfie));
    } catch {
      setProblem(t('ageCheck.idFailed', 'Your ID did not send. Check your connection and try again.'));
      setSending(false);
    }
  };

  return (
    <Panel
      title={t('ageCheck.idTitle', 'Show a photo ID')}
      text={t('ageCheck.idText', 'A passport, driving licence or national ID card. You can cover everything except your photo, date of birth and the expiry date.')}
      note={problem}
    >
      <div className="grid grid-cols-2 gap-3 pb-2">
        <PhotoTile label={t('ageCheck.idFront', 'Photo of your ID')} file={front} facing="environment" disabled={sending} onPick={pick(setFront)} />
        <PhotoTile label={t('ageCheck.idSelfie', 'Selfie taken now')} file={selfie} facing="user" disabled={sending} onPick={pick(setSelfie)} />
      </div>
      <Button size="lg" className="w-full rounded-[10px]" loading={sending} disabled={!front || !selfie} onClick={() => void send()}>{t('ageCheck.idSend', 'Agree and send')}</Button>
      {onFace && <Button variant="ghost" className="w-full rounded-[10px]" disabled={sending} onClick={onFace}>{t('ageCheck.useFace', 'Use the face check instead')}</Button>}
      <Small>{t('ageCheck.idPrivacy', 'Both photos are locked away, seen only by senior staff, and deleted once they decide.')}</Small>
    </Panel>
  );
}

function PhotoTile({ label, file, facing, disabled, onPick }: { label: string; file: File | null; facing: 'user' | 'environment'; disabled: boolean; onPick: (f: File) => void }) {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    if (!file) return setUrl(null);
    const next = URL.createObjectURL(file);
    setUrl(next);
    return () => URL.revokeObjectURL(next);
  }, [file]);
  return (
    <label className="relative flex aspect-[4/3] cursor-pointer flex-col items-center justify-center gap-2 overflow-hidden rounded-[12px] border border-border bg-foreground/5 p-3 text-[13px] font-medium text-foreground focus-within:ring-2 focus-within:ring-ring">
      <input
        type="file" accept="image/*" capture={facing} disabled={disabled} className="sr-only"
        onChange={e => { const next = e.target.files?.[0]; e.target.value = ''; if (next) onPick(next); }}
      />
      {url ? <img src={url} alt={label} className="absolute inset-0 h-full w-full object-cover" /> : <><Camera className="h-5 w-5" /><span>{label}</span></>}
    </label>
  );
}

export default AgeCheckSteps;
