import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Bug } from "lucide-react";
import ImageIcon from "@/components/ui/cut-icons/images";
import RefreshCw from "@/components/ui/cut-icons/refresh";
import Users from "@/components/ui/cut-icons/communities";
import LogOut from "@/components/ui/cut-icons/sign-out";
import X from "@/components/ui/cut-icons/close";
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { Drawer, DrawerContent, DrawerHeader, DrawerTitle, DrawerDescription } from '@/components/ui/drawer';
import { useAuth } from '@/contexts/AuthContext';
import { useSubmitFeatureRequest } from '@/hooks/use-feature-requests';
import { useSurfaceDraft } from '@/hooks/use-surface-draft';
import { ProfilesSection } from './settings/ProfilesSection';
import { useAccountSignOut } from './AccountSignOut';
import { captureBugScreenshot, describePageBug, enrichPageBugContext, type PageBugContext } from '@/lib/page-bug-report';

export default function QuickActionsDrawer({ context, initialReport, onClose }: { context: PageBugContext; initialReport: boolean; onClose: () => void }) {
  const { t } = useTranslation();
  const { isAuthenticated, openLoginModal, walletAddress } = useAuth();
  const [view, setView] = useState<'menu' | 'report' | 'profiles'>(initialReport ? 'report' : 'menu');
  const [message, setMessage] = useSurfaceDraft('quick-page-bug', '', context.page);
  const [details, setDetails] = useState(context);
  const [screenshot, setScreenshot] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [capturing, setCapturing] = useState(false);
  const { pending: busy, requestSignOut, signOutDialog } = useAccountSignOut({ onStart: onClose });
  const [error, setError] = useState(false);
  const submit = useSubmitFeatureRequest();
  const submitted = useRef(false);
  const owner = useRef(walletAddress);
  useEffect(() => { if (walletAddress !== owner.current) onClose(); }, [walletAddress, onClose]);
  useEffect(() => {
    if (view !== 'report') return;
    let live = true;
    setCapturing(true);
    const deadline = setTimeout(() => { if (live) { live = false; setCapturing(false); } }, 5000);
    void enrichPageBugContext(context).then(value => { if (live) setDetails(value); });
    void captureBugScreenshot().then(file => { if (live) { setScreenshot(file); setCapturing(false); } });
    return () => { live = false; clearTimeout(deadline); };
  }, [view, context]);
  useEffect(() => {
    if (!screenshot) { setPreview(null); return; }
    const url = URL.createObjectURL(screenshot);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [screenshot]);
  const close = () => { if (!busy && !submit.isPending) onClose(); };
  const send = async () => {
    if (!message.trim() || submitted.current || capturing) return;
    if (!isAuthenticated) { onClose(); openLoginModal(); return; }
    submitted.current = true;
    setError(false);
    try {
      await submit.mutateAsync({ title: message.trim().replace(/\s+/g, ' ').slice(0, 120), description: describePageBug(message, details), category: 'bug_fix', mediaFiles: screenshot ? [screenshot] : [] });
      if (setMessage.complete(message, '')) onClose();
    } catch { setError(true); } finally { submitted.current = false; }
  };
  const row = '-mx-3 flex w-[calc(100%+1.5rem)] items-center gap-3 rounded-xl px-3 py-3 text-left text-sm hover:bg-white/10 disabled:opacity-50';
  return <>
    <Drawer open onOpenChange={open => { if (!open) close(); }} dismissible={!busy && !submit.isPending}>
    <DrawerContent data-quick-actions-ui column className="px-4 pb-6 text-white">
      <DrawerHeader className="px-0 pr-10 text-left">
        <DrawerTitle>{view === 'report' ? t('quickActions.question') : view === 'profiles' ? t('sidebar.switchAccount') : t('quickActions.title')}</DrawerTitle>
        <DrawerDescription className={view === 'report' ? undefined : 'sr-only'}>{view === 'report' ? t('quickActions.publicNotice') : t('quickActions.hint')}</DrawerDescription>
      </DrawerHeader>
      <button aria-label={t('common.close')} className="absolute right-2 top-[7px] p-2" disabled={busy || submit.isPending} onClick={close}><X className="h-5 w-5" /></button>
      {view === 'menu' && <div>
        <button className={row} onClick={() => setView('report')}><Bug size={20} />{t('settings.reportBug')}</button>
        <button className={row} onClick={() => window.location.reload()}><RefreshCw size={20} />{t('quickActions.refresh')}</button>
        <button className={row} onClick={() => setView('profiles')}><Users size={20} />{t('sidebar.switchAccount')}</button>
        <button className={row} disabled={!isAuthenticated || busy} onClick={requestSignOut}><LogOut size={20} />{t('quickActions.logout')}</button>
      </div>}
      {view === 'profiles' && <div className="max-h-[65dvh] overflow-y-auto"><ProfilesSection onSelect={onClose} /></div>}
      {view === 'report' && <div className="space-y-3 overflow-y-auto">
        <textarea aria-label={t('quickActions.question')} placeholder={t('quickActions.placeholder')} value={message} onChange={e => setMessage(e.target.value)} maxLength={1500} rows={4} className="w-full resize-none rounded-xl border border-white/10 bg-white/5 p-3 text-sm placeholder:text-muted-foreground" />
        <div className="relative h-32 overflow-hidden rounded-xl">
          {capturing && <Skeleton role="status" aria-label={t('quickActions.capturing')} className="h-full w-full rounded-xl" />}
          {!capturing && preview && <>
            <img src={preview} alt={t('quickActions.screenshot')} className="h-full w-full rounded-xl border border-border object-contain" />
            <button type="button" data-item-x data-keep-dark className="absolute right-2 top-2 rounded-lg bg-black/60 p-2 text-white" aria-label={t('quickActions.removeScreenshot')} onClick={() => setScreenshot(null)}><X size={16} /></button>
          </>}
          {!capturing && !preview && <label className="flex h-full w-full cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-white/20 text-sm text-muted-foreground focus-within:ring-2 focus-within:ring-ring">
            <ImageIcon size={18} aria-hidden="true" />{t('quickActions.attachScreenshot')}
            <input type="file" accept="image/*" className="sr-only" onChange={event => { const file = event.target.files?.[0]; if (file && file.type.startsWith('image/') && file.size <= 20 * 1024 * 1024) { setScreenshot(file); setError(false); } else if (file) setError(true); event.target.value = ''; }} />
          </label>}
        </div>
        <Button size="lg" className="w-full rounded-[10px]" onClick={send} loading={submit.isPending} disabled={!message.trim() || capturing || submit.isPending}>{t(isAuthenticated ? 'quickActions.send' : 'quickActions.signIn')}</Button>
      </div>}
      {error && <p role="alert" className="mt-3 text-sm text-destructive">{t('quickActions.failed')}</p>}
    </DrawerContent>
    </Drawer>
    {signOutDialog}
  </>;
}
