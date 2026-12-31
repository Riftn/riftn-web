import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Input } from '@/components/ui/input';
import { useAskStore, type Question } from '@/lib/ask';

// Above every sheet, room and full screen player a question can be asked from.
const LAYER = 'z-[2147483640]';

export default function AskDialog() {
  const { t } = useTranslation();
  const current = useAskStore(state => state.questions[0]) as Question | undefined;
  // The words stay put while the dialog leaves.
  const [shown, setShown] = useState(current);
  const [text, setText] = useState(current?.text?.value ?? '');
  const field = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!current) return;
    setShown(current);
    setText(current.text?.value ?? '');
  }, [current]);

  const question = current ?? shown;
  if (!question) return null;
  const yes = () => current?.answer(current.text ? text : '');
  const ready = !question.text || question.text.readOnly || Boolean(text.trim());

  return (
    <AlertDialog open={Boolean(current)} onOpenChange={open => { if (!open) current?.answer(null); }}>
      <AlertDialogContent
        data-ask-dialog
        className={`w-[calc(100%-2rem)] max-w-sm ${LAYER}`}
        overlayClassName={LAYER}
        onOpenAutoFocus={event => {
          if (!field.current) return;
          event.preventDefault();
          field.current.focus();
          field.current.select();
        }}
      >
        <form className="contents" onSubmit={event => { event.preventDefault(); if (ready) yes(); }}>
          <AlertDialogHeader>
            <AlertDialogTitle>{question.title}</AlertDialogTitle>
            {/* Radix asks for a description; the title often says it all. */}
            <AlertDialogDescription className={question.body ? undefined : 'sr-only'}>{question.body ?? question.title}</AlertDialogDescription>
          </AlertDialogHeader>
          {question.text && (
            <Input
              ref={field}
              value={text}
              readOnly={question.text.readOnly}
              onChange={event => setText(event.target.value)}
              placeholder={question.text.placeholder}
              maxLength={question.text.maxLength}
              aria-label={question.text.placeholder ?? question.title}
              className="text-base sm:text-sm"
            />
          )}
          <AlertDialogFooter className={question.text?.readOnly ? 'grid sm:space-x-0' : 'grid grid-cols-2 gap-2 sm:space-x-0'}>
            {!question.text?.readOnly && <AlertDialogCancel type="button" className="mt-0">{t('common.cancel')}</AlertDialogCancel>}
            <AlertDialogAction
              type={question.text ? 'submit' : 'button'}
              disabled={!ready}
              data-keep-white={question.danger ? '' : undefined}
              onClick={event => {
                event.preventDefault();
                if (ready) yes();
              }}
              className={question.danger
                ? 'bg-none bg-red-600 text-white active:bg-red-700 [@media(hover:hover)]:hover:bg-red-500'
                : undefined}
            >
              {question.action}
            </AlertDialogAction>
          </AlertDialogFooter>
        </form>
      </AlertDialogContent>
    </AlertDialog>
  );
}
