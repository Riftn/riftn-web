import { SearchHost } from './ImmersiveSearch';
import { lazy, Suspense, useRef, useState, type MouseEventHandler, type ReactNode } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import ArrowLeft from '@/components/ui/cut-icons/back';
import Plus from '@/components/ui/cut-icons/add';
import Bell from '@/components/ui/cut-icons/alerts';
import MessageEnvelope from '@/components/ui/cut-icons/message-envelope';
import Menu from '@/components/ui/cut-icons/menu';
import Search from '@/components/ui/cut-icons/search';
import wordmark from '@/assets/riftn-wordmark-desktop-white.png';
import { useSidebarCollapse } from '@/contexts/SidebarCollapseContext';
import { useSearchHistory } from '@/hooks/use-search-history';
import { useAnyOverlayOpen } from '@/lib/overlay-open';
import { closeCommentsSplit } from '@/lib/comments-split';
import { exploreSearchHref } from './nav-search';
import { useChatInboxToggle } from '@/hooks/use-chat-inbox-dock';

const loadCreateMenu = () => import('../stories/StoryCreatePill');
const CreateMenu = lazy(() => loadCreateMenu().then(m => ({ default: m.CreateMenu })));

interface Props {
  post: boolean;
  guide?: { collapsed: boolean; toggle: () => void; parent: string; kids: boolean };
  logo?: ReactNode;
  onHome: MouseEventHandler<HTMLButtonElement>;
  onCreate: () => void;
  onWarm: () => void;
  actionLabel: string;
  connecting: boolean;
  signedIn: boolean;
  account?: { name: string; avatar: string | null; unread: number; messages?: number };
}

export function ImmersiveHeader(props: Props) {
  return props.guide && (props.post || props.guide.kids) ? <Toolbar {...props} rail={props.guide} /> : <FeedToolbar {...props} />;
}

function FeedToolbar(props: Props) {
  const { toggleCollapse, isCollapsed } = useSidebarCollapse();
  return <Toolbar {...props} rail={props.guide ?? { toggle: toggleCollapse, collapsed: isCollapsed }} />;
}

function Toolbar({ rail, post, guide, logo, onHome, onCreate, onWarm, actionLabel, connecting, signedIn, account }: Props & {
  rail: { toggle: () => void; collapsed: boolean };
}) {
  const { t } = useTranslation();
  const { addToHistory } = useSearchHistory();
  const navigate = useNavigate();
  const input = useRef<HTMLInputElement>(null);
  const overlay = useAnyOverlayOpen();
  const inbox = useChatInboxToggle();
  const createButton = useRef<HTMLButtonElement>(null);
  const [createPress, setCreatePress] = useState(0);
  const [createOpen, setCreateOpen] = useState(false);
  const messages = account?.messages ?? 0;
  const defaultLogo = <img data-riftn-logo="word" src={wordmark} alt="Riftn" width={108} height={36} />;

  function warm() {
    onWarm();
    if (signedIn) void loadCreateMenu().catch(() => undefined);
  }

  function goBack() {
    if (closeCommentsSplit()) return;
    if (window.history.state?.idx > 0) navigate(-1);
    else navigate(guide?.parent ?? '/app', { replace: true });
  }

  return (
    <header data-immersive-header style={{ zIndex: overlay ? 40 : 115 }}>
      <div className="flex min-w-0 items-center gap-2">
        <button type="button" className="im-icon" onClick={rail.toggle} aria-expanded={!rail.collapsed}
          aria-label={t('copy.041aefc44394', { defaultValue: 'Toggle sidebar' })}>
          <Menu className="size-6" />
        </button>
        <button type="button" onClick={onHome} aria-label={t('nav.home')}>
          <Suspense fallback={defaultLogo}>{logo ?? defaultLogo}</Suspense>
        </button>
        {post && <button type="button" className="im-icon" onClick={goBack} data-post-nav-back
          aria-label={guide ? t('copy.6aadac2f2b7a', { defaultValue: 'Go back' }) : t('copy.34c445f7d739', { defaultValue: 'Back to feed' })}>
          <ArrowLeft className="size-5" />
        </button>}
      </div>
      {guide && !guide.kids && <SearchHost />}
      {guide?.kids ? <div /> : <form role="search" onSubmit={event => {
        event.preventDefault();
        const query = input.current?.value.trim();
        if (!query) return input.current?.focus();
        addToHistory(query);
        navigate(exploreSearchHref(query));
      }}>
        <input ref={input} type="search" name="q" autoComplete="off"
          aria-label={t('common.search')} placeholder={t('common.search')} />
        <button type="submit" aria-label={t('common.search')}><Search className="size-[22px]" /></button>
      </form>}
      <div className="flex min-w-0 items-center justify-end gap-3">
        {!guide?.kids && <button ref={createButton} type="button" className="im-action" onMouseEnter={warm}
          onClick={signedIn ? () => setCreatePress(n => n + 1) : onCreate}
          aria-haspopup={signedIn ? 'menu' : undefined} aria-expanded={signedIn ? createOpen : undefined}
          onFocus={warm} onPointerDown={warm} disabled={connecting}>
          {signedIn && <Plus className="size-5 shrink-0" />}
          <span className="truncate">{actionLabel}</span>
        </button>}
        {createPress > 0 && <Suspense fallback={null}>
          <CreateMenu anchor={createButton.current} press={createPress} onPost={onCreate} onOpenChange={setCreateOpen} />
        </Suspense>}
        {account && <>
          <button type="button" className="im-icon" data-chat-inbox-toggle onClick={inbox.toggle}
            aria-label={t('nav.messages')} aria-pressed={inbox.open}>
            <MessageEnvelope className="size-[22px]" />
            {messages > 0 && <span className="im-unread">{messages > 99 ? '99+' : messages}</span>}
          </button>
          <Link className="im-icon" to="/app/notifications" aria-label={t('nav.notifications')}>
            <Bell className="size-[22px]" />
            {account.unread > 0 && <span className="im-unread">{account.unread > 99 ? '99+' : account.unread}</span>}
          </Link>
          <Link to="/app/profile" aria-label={t('nav.profile')} className="im-account" data-own-avatar="">
            {account.avatar ? <img src={account.avatar} alt="" /> : account.name.slice(0, 1).toUpperCase()}
          </Link>
        </>}
      </div>
    </header>
  );
}
