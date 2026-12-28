import { MessageField } from '@/components/ui/growing-field';
import type { ProfileAsk } from "./useProfileChat";
import { useState } from 'react';
import { ChevronLeft, Heart, PenLine, Plus, Zap, ArrowUp } from 'lucide-react';

import { useTranslation } from 'react-i18next';
import CutAssistant from '@/components/ui/cut-icons/assistant';
import type { ProfileData } from '@/hooks/use-dehub-profile';
import { formatCount } from '@/lib/format-count';

export function AskAiMenuRow({ onClick }: { onClick: () => void }) {
  const { t } = useTranslation();
  return (
    <button
      onClick={onClick}
      data-profile-ask-ai
      className="w-full flex items-center gap-3 px-1 py-2.5 rounded-xl hover:bg-white/10 transition-colors text-left"
    >
      <div className="w-8 h-8 flex items-center justify-center">
        <CutAssistant className="w-4 h-4 text-white" />
      </div>
      <span className="text-white font-medium">{t('profileAskAi.row', { defaultValue: 'Ask AI' })}</span>
    </button>
  );
}

interface ProfileAskAiRowsProps {
  profile: ProfileData;
  isFollowing: boolean;
  onBack: () => void;
  /** Closes the menu before the Assistant opens. */
  onClose: () => void;
  onAsk: (ask: ProfileAsk) => void;
}

export function ProfileAskAiRows({ profile, isFollowing, onBack, onClose, onAsk }: ProfileAskAiRowsProps) {
  const { t } = useTranslation();

  const [question, setQuestion] = useState('');
  const handle = profile.handle?.startsWith('@') ? profile.handle : `@${profile.handle || ''}`;
  const posts = profile.postsCount > 0 ? profile.postsCount : null;

  const ask = (prompt: string, key?: string) => {
    onClose();
    onAsk({ prompt, handle, key });
  };

  const actions = [
    !isFollowing && {
      key: 'followLikeAll',
      icon: <Plus className="w-4 h-4" />,
      title: t('profileAskAi.followLikeAll', { defaultValue: 'Follow and like everything' }),
      prompt: t('profileAskAi.promptFollowLikeAll', { handle, defaultValue: 'Follow {{handle}} and react to all of their posts' }),
      count: posts,
    },
    {
      key: 'likeAll',
      icon: <Heart className="w-4 h-4" />,
      title: t('profileAskAi.likeAll', { defaultValue: 'Like all their posts' }),
      prompt: t('profileAskAi.promptLikeAll', { handle, defaultValue: 'React to all of the posts by {{handle}}' }),
      count: posts,
    },
    {
      key: 'catchUp',
      icon: <Zap className="w-4 h-4" />,
      title: t('profileAskAi.catchUp', { defaultValue: 'Catch me up' }),
      prompt: t('profileAskAi.promptCatchUp', { handle, defaultValue: 'Catch me up on what {{handle}} has posted lately' }),
      count: null,
    },
    {
      key: 'message',
      icon: <PenLine className="w-4 h-4" />,
      title: t('profileAskAi.message', { defaultValue: 'Write them a message' }),
      prompt: t('profileAskAi.promptMessage', { handle, defaultValue: 'Help me write a message to {{handle}}' }),
      count: null,
    },
  ].filter(Boolean) as { key: string; icon: JSX.Element; title: string; prompt: string; count: number | null }[];

  const submit = () => {
    const q = question.trim();
    if (!q) return;
    ask(t('profileAskAi.promptAbout', { handle, question: q, defaultValue: 'About {{handle}}: {{question}}' }));
  };

  return (
    <div className="flex flex-col" data-profile-ask-ai-rows>
      <button
        onClick={onBack}
        data-swipe-back
        className="flex items-center gap-2 px-1 py-1.5 text-white/60 hover:text-white transition-colors self-start"
      >
        <ChevronLeft className="w-4 h-4" />
        <span className="text-sm font-medium">{t('profileAskAi.back', { defaultValue: 'Back' })}</span>
      </button>

      <div className="flex items-center gap-3 px-1 pb-2">
        <img
          src={profile.avatarUrl || '/placeholder.svg'}
          alt=""
          className="w-11 h-11 rounded-avatar object-cover shrink-0 bg-white/10"
        />
        <div className="min-w-0">
          <div className="text-white font-semibold truncate">
            {t('profileAskAi.title', { handle, defaultValue: 'Ask AI about {{handle}}' })}
          </div>
          <div className="text-xs text-white/50">
            {t('profileAskAi.sub', { defaultValue: 'The Assistant does it, you confirm' })}
          </div>
        </div>
        <CutAssistant className="w-7 h-7 ml-auto text-white shrink-0" />
      </div>

      {actions.map((a) => (
        <button
          key={a.key}
          onClick={() => ask(a.prompt, a.key)}
          data-ask-ai-action={a.key}
          className="w-full flex items-center gap-3 px-1 py-2.5 rounded-xl hover:bg-white/10 transition-colors text-left text-white"
        >
          <span className="w-8 h-8 flex items-center justify-center shrink-0">{a.icon}</span>
          <span className="min-w-0 flex-1 font-medium">{a.title}</span>
          {a.count != null && <span className="shrink-0 text-[13px] tabular-nums text-white/60">{formatCount(a.count)}</span>}
        </button>
      ))}

      <form
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
        className="mt-1.5 flex items-end gap-2 pl-4 pr-1.5 py-1.5 rounded-xl bg-white/[0.06] border border-white/15"
      >
        <MessageField
          value={question}
          onValue={setQuestion}
          onSend={submit}
          placeholder={t('profileAskAi.placeholder', { handle, defaultValue: 'Ask anything about {{handle}}…' })}
          className="flex-1 min-w-0 bg-transparent text-sm text-white placeholder:text-white/40 outline-none py-1.5 max-md:leading-6 md:self-center"
          enterKeyHint="send"
        />
        <button
          type="submit"
          data-keep-white
          disabled={!question.trim()}
          aria-label={t('profileAskAi.send', { defaultValue: 'Send' })}
          className="w-9 h-9 rounded-full bg-white text-black flex items-center justify-center shrink-0 disabled:opacity-40"
        >
          <ArrowUp className="w-4 h-4" />
        </button>
      </form>
    </div>
  );
}
