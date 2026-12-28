import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import Camera from '@/components/ui/cut-icons/camera';
import { Button } from '@/components/ui/button';
import {
  getAgeCheck, sendAgeFace, sendAgeId, startAgeFace, withdrawAgeId,
  type AgeCheckStatus, type AgeFaceAnswer,
} from '@/lib/api/dehub/age-check';
import { FaceCamera, FaceRing, type CameraTrouble, type FacePhotos } from './FaceCamera';

interface AgeCheckStepsProps {
  /** Where the account stands, when the caller already knows: the first screen is then the right one. */
  initial?: AgeCheckStatus | null;
  /** The account just passed, or already had. */
  onPassed: () => void;
  onClose: () => void;
}

type Step =
  | { at: 'loading' } | { at: 'down' } | { at: 'intro'; note?: string }
  | { at: 'camera' } | { at: 'trouble'; trouble: CameraTrouble } | { at: 'checking'; photo: Blob }
  | { at: 'id'; note?: string } | { at: 'review' };

const MAX_BYTES = 12_000_000;
/** From here on the wait gets a second line, so it doesn't look stuck. */
const SLOW_MS = 9_000;
const wait = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));
/** No answer came back at all, as opposed to the server saying no. */
const unanswered = (error: unknown) => typeof (error as { status?: unknown } | null)?.status !== 'number';
const codeOf = (error: unknown) => (error as { code?: string } | null)?.code;

/**
 * Showing you are an adult, inside whatever sheet asks for it: a face check,
 * then a photo ID for anyone it can't pass. Opens where the account left off.
 */
export function AgeCheckSteps({ initial, onPassed, onClose }: AgeCheckStepsProps) {
  const { t } = useTranslation();
  const attempt = useRef('');
  const gone = useRef(false);
  useEffect(() => { gone.current = false; return () => { gone.current = true; }; }, []);

  /** The screen for where the account stands. Null when it has passed. */
  const stepFor = (s: AgeCheckStatus): Step | null => {
    if (s.status === 'passed') return null;
    if (s.status === 'review') return { at: 'review' };
    if (s.status === 'rejected') {
      const why = {
        under_age: t('ageCheck.whyUnderAge', 'You need to be 18 or older to see mature content.'),
        unreadable: t('ageCheck.whyUnreadable', 'We could not read your ID. Send a sharper photo with all four corners showing.'),
        no_match: t('ageCheck.whyNoMatch', 'Your selfie did not match the photo on the ID. Send both again.'),
        not_accepted: t('ageCheck.whyNotAccepted', 'We can only take a passport, driving licence or national ID card.'),
      }[s.reason ?? 'not_accepted'];
      return { at: 'id', note: why };
    }
    return s.face.open ? { at: 'intro' } : { at: 'id' };
  };

  const [step, setStep] = useState<Step>(() => (initial && stepFor(initial)) || { at: 'loading' });
  const [busy, setBusy] = useState(false);
  const [face, setFace] = useState(initial?.face ?? { open: true, left: 5 });

  const show = (s: AgeCheckStatus) => {
    if (gone.current) return;
    setFace(s.face);
    const next = stepFor(s);
    if (next) setStep(next);
    else onPassed();
  };

  const load = () => {
    setStep({ at: 'loading' });
    getAgeCheck().then(show, () => setStep({ at: 'down' }));
  };
  // Once per opening: a new handler from the parent must not restart the check.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { if (!initial || initial.status === 'passed') load(); }, []);

  const toId = (note?: string) => setStep({ at: 'id', note });
  const toFace = () => setStep({ at: 'camera' });
  const noAnswer = t('ageCheck.noAnswer', 'The face check is not answering. Try again soon, or use your ID.');

  /** Where things stand now, with a line about the try that just ended. */
  const settle = async (note: string) => {
    const now = await getAgeCheck().catch(() => null);
    if (gone.current) return;
    if (!now) return setStep({ at: 'intro', note });
    if (now.status !== 'none' && now.status !== 'rejected') return show(now);
    setFace(now.face);
    setStep(now.face.open ? { at: 'intro', note } : { at: 'id', note });
  };

  const begin = async () => {
    try {
      const { id, moves } = await startAgeFace();
      attempt.current = id;
      return moves;
    } catch (error) {
      // Out of tries, or decided in another tab: the server knows which.
      await settle(noAnswer);
      throw error;
    }
  };

  /**
   * Sends the photos, and once more if the connection dropped. The same try
   * only ever counts once, so when the first one did arrive, its outcome is
   * read from the account instead.
   */
  const send = async (photos: FacePhotos): Promise<AgeFaceAnswer | null> => {
    const id = attempt.current;
    let dropped = false;
    try {
      return await sendAgeFace(id, photos);
    } catch (error) {
      if (!unanswered(error)) throw error;
      dropped = true;
    }
    await wait(1_500);
    try {
      return await sendAgeFace(id, photos);
    } catch (error) {
      if (!dropped || codeOf(error) !== 'AGE_CHECK_EXPIRED') throw error;
    }
    for (let i = 0; i < 5 && !gone.current; i++) {
      const now = await getAgeCheck().catch(() => null);
      if (now?.status === 'passed') return { result: 'passed' };
      if (now && !now.face.open) return { result: 'id_needed' };
      await wait(4_000);
    }
    return null;
  };

  const check = async (photos: FacePhotos) => {
    setStep({ at: 'checking', photo: photos.front });
    try {
      const answer = await send(photos);
      if (gone.current) return;
      if (!answer) return await settle(noAnswer);
      if (answer.result === 'passed') return onPassed();
      if (answer.result === 'id_needed') {
        setFace({ open: false, left: 0 });
        return toId(t('ageCheck.needId', 'We could not tell from your face alone. This happens to plenty of adults. A photo ID settles it.'));
      }
      await settle({
        face: t('ageCheck.retryFace', 'We could not see your face well. Find better light and take off glasses, hats or masks.'),
        live: t('ageCheck.retryLive', 'We need to see you live at the camera, on your own.'),
        moves: t('ageCheck.retryMoves', 'We missed one of the moves. Hold each one until the ring fills.'),
      }[answer.hint]);
    } catch (error) {
      await settle(codeOf(error) === 'AGE_CHECK_EXPIRED' ? t('ageCheck.tookLong', 'That took too long, so we stopped. Start again when you are ready.') : noAnswer);
    }
  };

  switch (step.at) {
    case 'loading':
      return (
        <Panel>
          <Button variant="ghost" loading disabled className="mx-auto">{t('ageCheck.loading', 'One moment')}</Button>
        </Panel>
      );
    case 'checking':
      return <Checking photo={step.photo} />;
    case 'down':
      return (
        <Panel text={t('ageCheck.down', 'The age check is not available right now. Try again soon.')}>
          <Button size="lg" className="w-full rounded-[10px]" onClick={load}>{t('ageCheck.tryAgain', 'Try again')}</Button>
        </Panel>
      );
    case 'camera':
      return (
        <Panel>
          <FaceCamera begin={begin} onDone={photos => void check(photos)} onTrouble={trouble => setStep({ at: 'trouble', trouble })} />
          <Button variant="ghost" className="w-full rounded-[10px]" onClick={() => toId()}>{t('ageCheck.useId', 'Use a photo ID instead')}</Button>
        </Panel>
      );
    case 'trouble':
      return <CameraHelp trouble={step.trouble} onRetry={toFace} onId={() => toId()} />;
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
      return <IdStep note={step.note} onSent={show} onFace={face.open ? () => setStep({ at: 'intro' }) : undefined} />;
    case 'intro':
      return (
        <Panel
          title={t('ageCheck.title', 'Quick age check')}
          text={step.note ? undefined : t('ageCheck.intro', 'Look at the camera and make two small moves. A computer guesses your age from your face, which takes about ten seconds.')}
          note={step.note}
        >
          <Button size="lg" className="w-full rounded-[10px]" onClick={toFace}>
            <Camera />
            {step.note ? t('ageCheck.tryAgain', 'Try again') : t('ageCheck.start', 'Agree and start')}
          </Button>
          <Button variant="ghost" className="w-full rounded-[10px]" onClick={() => toId()}>{t('ageCheck.useId', 'Use a photo ID instead')}</Button>
          {step.note && face.left < 5 && <Small>{t('ageCheck.triesLeft', { defaultValue: 'Tries left today: {{left}}', left: face.left })}</Small>}
          <Small>{t('ageCheck.facePrivacy', 'Your photos are used for this check only and are never saved. We keep just the answer.')}</Small>
        </Panel>
      );
  }
}

/** The photo just taken stays in the ring while the server looks, so nothing jumps. */
function Checking({ photo }: { photo: Blob }) {
  const { t } = useTranslation();
  const url = useObjectUrl(photo);
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    const timer = setTimeout(setSlow, SLOW_MS, true);
    return () => clearTimeout(timer);
  }, []);
  return (
    <Panel>
      <div className="flex flex-col items-center gap-5 pb-2 pt-5">
        <FaceRing step={3} scanning>{url && <img src={url} alt="" className="h-full w-full -scale-x-100 object-cover" />}</FaceRing>
        <div className="flex min-h-12 flex-col items-center gap-0.5 text-center" role="status">
          <p className="text-base font-semibold text-foreground">{t('ageCheck.checkingLong', 'Checking your photos')}</p>
          {slow && <p className="face-camera-line text-sm text-muted-foreground">{t('ageCheck.checkingSlow', 'Still going. This can take up to a minute.')}</p>}
        </div>
      </div>
      {/* The button under the camera was here: without its room the picture would drop. */}
      <div aria-hidden className="h-10" />
    </Panel>
  );
}

/** What to do about the camera, before anyone is asked for their ID. */
function CameraHelp({ trouble, onRetry, onId }: { trouble: CameraTrouble; onRetry: () => void; onId: () => void }) {
  const { t } = useTranslation();
  const retry = useRef(onRetry);
  retry.current = onRetry;
  // Switched on in the browser's own menu: carry on without another tap.
  useEffect(() => {
    if (trouble !== 'blocked') return;
    let permission: PermissionStatus | null = null;
    let off = false;
    const changed = () => { if (permission?.state === 'granted') retry.current(); };
    navigator.permissions?.query({ name: 'camera' as PermissionName }).then(p => {
      if (off) return;
      permission = p;
      p.addEventListener('change', changed);
    }).catch(() => {});
    return () => { off = true; permission?.removeEventListener('change', changed); };
  }, [trouble]);

  const [title, text] = {
    blocked: [t('ageCheck.blockedTitle', 'Turn on your camera'), t('ageCheck.blockedText', 'Your browser is blocking it. Tap the icon beside the web address, allow the camera, then try again.')],
    missing: [t('ageCheck.missingTitle', 'No camera here'), t('ageCheck.missingText', 'Sign in to Riftn on your phone and do the check there. It counts for your account everywhere.')],
    busy: [t('ageCheck.busyTitle', 'Your camera is busy'), t('ageCheck.busyText', 'Another app or tab is using it. Close that, then try again.')],
  }[trouble];
  return (
    <Panel title={title} text={text}>
      <Button size="lg" className="w-full rounded-[10px]" onClick={onRetry}><Camera />{t('ageCheck.tryAgain', 'Try again')}</Button>
      <Button variant="ghost" className="w-full rounded-[10px]" onClick={onId}>{t('ageCheck.useId', 'Use a photo ID instead')}</Button>
    </Panel>
  );
}

function useObjectUrl(file: Blob | null) {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    if (!file) return setUrl(null);
    const next = URL.createObjectURL(file);
    setUrl(next);
    return () => URL.revokeObjectURL(next);
  }, [file]);
  return url;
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
  const url = useObjectUrl(file);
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
