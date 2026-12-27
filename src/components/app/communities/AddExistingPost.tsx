import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { addCommunityPost } from '@/lib/community-posts';
import { KitButton } from '@/components/app/page-kit/PageKit';
import { ButtonLoader } from '@/components/app/DeHubLoader';

export function AddExistingPost({ communityId, wallet }: { communityId:string; wallet:string }) {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const [input,setInput] = useState('');
  const [busy,setBusy] = useState(false);
  const [errorKey,setErrorKey] = useState<string | null>(null);
  return <form data-scene-pane className="mb-4 space-y-2" onSubmit={async e => {
    e.preventDefault();
    if (busy || !input.trim()) return;
    setErrorKey(null);
    setBusy(true);
    try {
      await addCommunityPost(communityId,wallet,input);
      setInput('');
      await qc.invalidateQueries({queryKey:['community-feed']});
      toast.success(t('communities.existingPost.added'));
    } catch (error) {
      const key=error instanceof Error && ['invalidLink','unavailable','signIn'].includes(error.message) ? error.message : 'failed';
      setErrorKey(key);
    }
    finally { setBusy(false); }
  }}>
    <div className="flex items-center gap-2">
      <input aria-label={t('communities.existingPost.add')} value={input} onChange={e=>{setInput(e.target.value);setErrorKey(null);}}
        placeholder={t('communities.existingPost.placeholder')} disabled={busy}
        aria-invalid={Boolean(errorKey)} aria-describedby={errorKey ? `community-post-error-${communityId}` : undefined}
        className="h-[42px] min-w-0 flex-1 rounded-xl border border-white/15 bg-white/5 px-3 text-base text-white sm:text-sm" />
      <KitButton type="submit" variant="quiet" disabled={busy || !input.trim()}>
        {busy ? <ButtonLoader /> : t('readLanguages.add', { defaultValue: 'Add' })}
      </KitButton>
    </div>
    {errorKey && <p id={`community-post-error-${communityId}`} role="alert" className="text-sm text-red-400">
      {t(`communities.existingPost.${errorKey}`)}
    </p>}
  </form>;
}
