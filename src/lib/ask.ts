/**
 * One question at a time, in our own dialog.
 *
 * The browser's own confirm and prompt boxes can't be themed or translated
 * past their two buttons, and on phones they name the website instead of the
 * thing being asked about. Every "are you sure" outside a screen that already
 * has its own dialog goes through here.
 *
 * AskHost draws the question. Where no host is mounted (a standalone page, a
 * unit test) the browser's own box still asks, so nothing is ever done
 * without an answer.
 */
import { create } from 'zustand';

export type AskOptions = {
  /** The button that says yes, named after what it does: "Delete", "Leave". */
  action: string;
  /** Said under the question, only when the question needs it. */
  body?: string;
  /** Red button. For things that can't be taken back. */
  danger?: boolean;
};

export type AskTextOptions = Omit<AskOptions, 'danger'> & {
  value?: string;
  /** Shows a value to copy by hand instead of asking for one. */
  readOnly?: boolean;
  placeholder?: string;
  maxLength?: number;
};

export type Question = AskOptions & {
  id: number;
  title: string;
  text?: { value: string; readOnly: boolean; placeholder?: string; maxLength?: number };
  answer: (reply: string | null) => void;
};

type AskState = { questions: Question[]; hosts: number };

export const useAskStore = create<AskState>(() => ({ questions: [], hosts: 0 }));

let nextId = 1;

function ask(question: Omit<Question, 'id' | 'answer'>): Promise<string | null> {
  return new Promise(resolve => {
    // A second tap while the first question is still opening is not a second
    // question: answering both would do the thing twice.
    if (useAskStore.getState().questions.some(q => q.title === question.title && q.body === question.body)) {
      resolve(null);
      return;
    }
    const id = nextId++;
    const answer = (reply: string | null) => {
      useAskStore.setState(state => ({ questions: state.questions.filter(q => q.id !== id) }));
      resolve(reply);
    };
    useAskStore.setState(state => ({ questions: [...state.questions, { ...question, id, answer }] }));
  });
}

/** "Delete Mia? This can't be undone." reads as a question and the line under it. */
export function splitQuestion(words: string): { title: string; body?: string } {
  const parts = words.match(/^(.+?[?？؟])\s+(\S.*)$/s);
  return parts ? { title: parts[1], body: parts[2] } : { title: words };
}

const hasHost = () => useAskStore.getState().hosts > 0;

export async function askConfirm(question: string, options: AskOptions): Promise<boolean> {
  if (!hasHost()) {
    return typeof window !== 'undefined' && typeof window.confirm === 'function'
      ? window.confirm([question, options.body].filter(Boolean).join('\n\n'))
      : false;
  }
  const words = options.body ? { title: question } : splitQuestion(question);
  return (await ask({ ...options, ...words })) !== null;
}

/** The trimmed answer, or null when it was dismissed or left empty. */
export async function askText(title: string, { value = '', readOnly = false, placeholder, maxLength, ...options }: AskTextOptions): Promise<string | null> {
  const reply = hasHost()
    ? await ask({ ...options, title, text: { value, readOnly, placeholder, maxLength } })
    : typeof window !== 'undefined' && typeof window.prompt === 'function'
      ? window.prompt([title, options.body].filter(Boolean).join('\n\n'), value)
      : null;
  return reply?.trim() || null;
}
