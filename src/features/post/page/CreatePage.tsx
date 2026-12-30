/**
 * Creating a post as a page of its own (Immersive, desktop).
 *
 * What you are making fills the left, every setting sits in tiles on the
 * right, and the button that sends it is always at the bottom right. The
 * composer's own parts are drawn into slots (see slots.tsx), so everything
 * here behaves exactly as it does in the sheet phones and other themes use.
 */
import { lazy, Suspense, useEffect, useState, type DragEvent, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { formatDistanceToNowStrict } from 'date-fns';
import { BarChart2 } from 'lucide-react';
import Docs from '@/components/ui/cut-icons/docs';
import Images from '@/components/ui/cut-icons/images';
import Mic from '@/components/ui/cut-icons/mic';
import Music from '@/components/ui/cut-icons/music';
import Shorts from '@/components/ui/cut-icons/shorts';
import Video from '@/components/ui/cut-icons/video';
import Upload from '@/components/ui/cut-icons/upload';
import X from '@/components/ui/cut-icons/close';
import { EmojiGifPicker } from '@/components/app/chat/EmojiGifPicker';
import { BannedAccountNotice } from '@/components/app/BannedAccountNotice';
import { useAuth } from '@/contexts/AuthContext';
import { useOptionalGlobalDropZone } from '@/hooks/use-global-drop-zone';
import { formatCount } from '@/lib/format-count';
import { overlayRoot } from '@/lib/overlay-root';
import { buildAvatarUrl } from '@/lib/media-url';
import type { StoryAuthor } from '@/lib/api/dehub/stories';
import type { Draft } from '../components/DraftsSheet';
import type { usePostForm } from '../hooks/usePostForm';
import type { LiveDevices } from '../types';
import { ComicWork } from './ComicWork';
import { useComposerActions } from './ComposerActions';
import { CoverCard, LiveWork, StageWork } from './LiveWork';
import { PollWork, QuizWork } from './QuestionWork';
import { Section, useTypeLabels } from './PageParts';
import { SlotHost } from './slots';
import { LyricsField } from '@/components/app/audio/LyricsField';
import { CREATE_TYPES, OWN_MAKER, QUOTE_TYPES, WORDS_LABEL, type CreateType } from './types';
import './create-page.css';

const StoryCreator = lazy(() => import('@/components/app/stories/StoryCreator').then((m) => ({ default: m.StoryCreator })));
const StatusWork = lazy(() => import('./StatusWork'));
const CreateNftPanel = lazy(() => import('@/components/app/nft-market/CreateNftPanel').then((m) => ({ default: m.CreateNftPanel })));

type Form = ReturnType<typeof usePostForm>;

interface CreatePageProps {
  type: CreateType;
  onType: (type: CreateType) => void;
  quoting: boolean;
  banned: boolean;
  form: Form;
  drafts: Draft[];
  onOpenDrafts: () => void;
  onLoadDraft: (draft: Draft) => void;
  onClose: () => void;
  /** Closes without keeping a draft: a story, status or NFT of its own went out. */
  onDone: () => void;
  devices: LiveDevices;
  onDevices: (devices: LiveDevices) => void;
  onAir: boolean;
  comicLimit: number;
  scheduledLives: ReactNode;
  /** The composer itself. It draws into the slots below. */
  children: ReactNode;
}

export function CreatePage(props: CreatePageProps) {
  const { type, onType, quoting, banned, form, drafts, onOpenDrafts, onClose, onDone, children } = props;
  const { t } = useTranslation();
  const labels = useTypeLabels();
  const { walletAddress, user, openLoginModal } = useAuth();
  const drop = useOptionalGlobalDropZone();
  const [dragging, setDragging] = useState(false);

  // The page behind keeps its place but is not drawn or reachable meanwhile.
  useEffect(() => {
    const root = document.documentElement;
    root.setAttribute('data-create-page', '');
    return () => root.removeAttribute('data-create-page');
  }, []);
  // Files dropped here go in this post, not into a new one.
  const suppress = drop?.suppressGlobalDrop;
  const release = drop?.unsuppressGlobalDrop;
  useEffect(() => {
    suppress?.();
    return () => release?.();
  }, [suppress, release]);

  const own = OWN_MAKER.has(type);
  const takesFiles = !own && type !== 'article' && type !== 'poll' && type !== 'quiz' && !banned;
  const hasFiles = (e: DragEvent) => takesFiles && Array.from(e.dataTransfer.types).includes('Files');
  const me: StoryAuthor | null = walletAddress ? {
    address: walletAddress,
    username: user?.username ?? null,
    displayName: user?.displayName ?? null,
    avatarImageUrl: user?.avatarImageUrl || null,
  } : null;

  const page = (
    <div
      className="cp-root"
      data-post-modal
      data-create-page-root
      data-type={type}
      data-no-navigate
      role="region"
      aria-label={quoting ? t('copy.6570c039b004', { defaultValue: 'Quote post' }) : t('copy.2530702b87b0', { defaultValue: 'Create a post' })}
      onDragOver={(e) => { if (hasFiles(e)) { e.preventDefault(); setDragging(true); } }}
      onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setDragging(false); }}
      onDrop={(e) => {
        setDragging(false);
        if (!hasFiles(e) || !e.dataTransfer.files.length) return;
        e.preventDefault();
        if (type === 'comic') void form.actions.addComicPages(Array.from(e.dataTransfer.files));
        else form.actions.handleFileDrop(e.dataTransfer.files);
      }}
    >
      <header className="cp-head">
        {quoting && <h1>{t('copy.6570c039b004', { defaultValue: 'Quote post' })}</h1>}
        <div className="cp-types" role="tablist" aria-label={t('createPage.types', { defaultValue: 'What to make' })}>
          {(quoting ? QUOTE_TYPES : CREATE_TYPES).map((id) => (
            <button key={id} type="button" role="tab" aria-selected={id === type || (quoting && id === 'post' && !QUOTE_TYPES.includes(type))} data-contrast-solid={id === type ? '' : undefined} onClick={() => onType(id)}>{labels[id]}</button>
          ))}
        </div>
        {!banned && <button type="button" className="cp-head-tool" onClick={onOpenDrafts}><Docs />{t('drafts.title', { defaultValue: 'Drafts' })}</button>}
        <button type="button" className="cp-head-tool" onClick={onClose} aria-label={t('copy.7d9eb7acb13e', { defaultValue: 'Close' })} title={t('copy.7d9eb7acb13e', { defaultValue: 'Close' })}><X /></button>
      </header>
      {banned ? <BannedAccountNotice /> : own ? (
        <Suspense fallback={<div className="cp-grid" aria-busy="true" />}>
          {!me ? (
            <div className="cp-signin">
              <b>{t('createPage.signIn', { defaultValue: 'Sign in to make this' })}</b>
              <button type="button" className="cp-btn" data-solid="" data-contrast-solid="" onClick={() => openLoginModal()}>{t('createPage.signInCta', { defaultValue: 'Sign in' })}</button>
            </div>
          ) : type === 'story' ? <StoryCreator page onClose={onDone} />
            : type === 'status' ? <StatusWork me={me} onDone={onDone} />
              : <CreateNftPanel page start="nft" onOpen={() => undefined} onDone={onDone} onEarnDone={onDone} />}
        </Suspense>
      ) : (
        <div className="cp-grid">
          <div className="cp-work"><Work {...props} drafts={drafts} /></div>
          <aside className="cp-side"><Side {...props} /></aside>
        </div>
      )}
      {children}
      {dragging && <div className="cp-dropping" aria-hidden><span>{t('createPage.dropHere', { defaultValue: 'Drop it anywhere here' })}</span></div>}
    </div>
  );
  return createPortal(page, overlayRoot() ?? document.body);
}

function Who() {
  const { user, walletAddress } = useAuth();
  const { authorName } = useComposerActions();
  const avatar = walletAddress ? buildAvatarUrl(walletAddress, user?.avatarImageUrl, 120) : null;
  return (
    <div className="cp-who">
      <span className="cp-face">{avatar ? <img src={avatar} alt="" /> : <b>{authorName.charAt(0).toUpperCase()}</b>}</span>
      <div><b>{authorName}</b>{user?.username && <i>@{user.username}</i>}</div>
    </div>
  );
}

/** Empty photos, video, short or song: one big place to put the file. */
function DropZone({ type }: { type: CreateType }) {
  const { t } = useTranslation();
  const { pickFiles, record, camera } = useComposerActions();
  const kind = type === 'photos' ? 'image' : type === 'song' ? 'audio' : 'video';
  const Icon = type === 'photos' ? Images : type === 'song' ? Music : type === 'short' ? Shorts : Video;
  const words = type === 'photos' ? t('createPage.empty.photos', { defaultValue: 'Drop your photos here' })
    : type === 'song' ? t('createPage.empty.song', { defaultValue: 'Drop your song here' })
      : type === 'short' ? t('createPage.empty.short', { defaultValue: 'Drop your Short here' })
        : t('createPage.empty.video', { defaultValue: 'Drop your video here' });
  return (
    <div className="cp-drop cp-zone" data-tall={type === 'short' || undefined}>
      <Icon />
      <b>{words}</b>
      {type === 'short' && <span>{t('createPage.empty.shortHint', { defaultValue: 'Up to 90 seconds, tall video looks best' })}</span>}
      <div>
        <button type="button" className="cp-btn" data-solid="" data-contrast-solid="" onClick={() => pickFiles(kind)}>{t('createPage.choose', { defaultValue: 'Choose from this computer' })}</button>
        {type === 'song'
          ? <button type="button" className="cp-btn" onClick={record}><Mic />{t('createPage.record', { defaultValue: 'Record' })}</button>
          : <button type="button" className="cp-btn" onClick={camera}><Video />{t('createPage.camera', { defaultValue: 'Use camera' })}</button>}
      </div>
    </div>
  );
}

function DraftShelf({ drafts, onOpen, onLoad }: { drafts: Draft[]; onOpen: () => void; onLoad: (draft: Draft) => void }) {
  const { t } = useTranslation();
  const shown = drafts.slice(0, 3);
  if (!shown.length) return null;
  return (
    <Section title={t('createPage.pickUp', { defaultValue: 'Pick up a draft' })} hint={<button type="button" onClick={onOpen}>{t('createPage.saved', { defaultValue: '{{total}} saved', total: formatCount(drafts.length) })}</button>}>
      <div className="cp-drafts">
        {shown.map((d) => {
          const made = new Date(d.createdAt);
          return (
            <button key={d.id} type="button" className="cp-field" onClick={() => onLoad(d)}>
              <b>{d.articleTitle || d.text.trim() || t('createPage.untitled', { defaultValue: 'No words yet' })}</b>
              {!Number.isNaN(made.getTime()) && <i>{formatDistanceToNowStrict(made, { addSuffix: true })}</i>}
            </button>
          );
        })}
      </div>
    </Section>
  );
}

function Work({ type, onType, quoting, form, drafts, onOpenDrafts, onLoadDraft, devices, onDevices, onAir, comicLimit, scheduledLives }: CreatePageProps) {
  const { t } = useTranslation();
  const { state, actions } = form;
  const { pickFiles, addFile, authorName } = useComposerActions();
  const { user, walletAddress } = useAuth();
  const quoted = quoting && <SlotHost name="quoted" className="cp-quoted" />;
  const lyrics = form.computed.takesLyrics && <div className="cp-field"><LyricsField value={state.lyrics} onChange={actions.setLyrics} /></div>;
  const extras = <><SlotHost name="links" /><SlotHost name="notes" /></>;
  const cover = state.media.find((m) => m.type === 'image');

  switch (type) {
    case 'article':
      return <SlotHost name="article" />;
    case 'live':
      return <><LiveWork devices={devices} onDevices={onDevices} title={state.titleText} onTitle={actions.setTitleText} onAir={onAir} scheduled={scheduledLives} />{quoted}{extras}</>;
    case 'stage':
      return <><StageWork title={state.titleText} onTitle={actions.setTitleText} name={authorName} avatar={walletAddress ? buildAvatarUrl(walletAddress, user?.avatarImageUrl, 256) || null : null} cover={cover} onAir={onAir} />{extras}</>;
    case 'poll':
      return state.poll && <><Who />{state.showTitle && <SlotHost name="title" />}<PollWork poll={state.poll} onChange={actions.setPoll} />{quoted}{extras}</>;
    case 'quiz':
      return state.quiz && <>{state.showTitle && <SlotHost name="title" />}<QuizWork quiz={state.quiz} onChange={actions.setQuiz} />{quoted}{extras}</>;
    case 'comic':
      return (
        <>
          <ComicWork
            media={state.media} limit={comicLimit} title={state.titleText} border={state.comicBorder}
            onTitle={actions.setTitleText} onBorder={actions.setComicBorder} onAdd={actions.addComicPages}
            onReplace={actions.replaceImageFile} onRemove={actions.removeMedia} onMove={actions.moveMedia}
            onCaption={actions.setMediaCaption} onAlt={actions.setMediaDescription}
          />
          {extras}
        </>
      );
    case 'photos':
      return (
        <>
          {state.media.length ? <SlotHost name="media" className="cp-stack" /> : <DropZone type={type} />}
          {state.showTitle && <SlotHost name="title" />}
          <div className="cp-write" data-size="m"><SlotHost name="words" /><SlotHost name="tools" /></div>
          {quoted}{extras}
        </>
      );
    case 'video':
    case 'short':
      return <>{state.media.length ? <SlotHost name="media" className="cp-stack" /> : <DropZone type={type} />}{lyrics}{quoted}{extras}</>;
    case 'song':
      return (
        <>
          {state.media.length ? <SlotHost name="media" className="cp-stack" /> : <DropZone type={type} />}
          <div className="cp-write" data-size="m"><SlotHost name="words" /><SlotHost name="tools" /></div>
          {lyrics}{quoted}{extras}
        </>
      );
    default: {
      const add = [
        { id: 'photos', icon: <Images />, label: t('createPage.type.photos', { defaultValue: 'Photos' }), onClick: () => pickFiles('image') },
        { id: 'video', icon: <Video />, label: t('createPage.type.video', { defaultValue: 'Video' }), onClick: () => pickFiles('video') },
        { id: 'song', icon: <Music />, label: t('createPage.type.song', { defaultValue: 'Song' }), onClick: () => pickFiles('audio') },
        { id: 'poll', icon: <BarChart2 />, label: t('createPage.type.poll', { defaultValue: 'Poll' }), onClick: () => onType('poll') },
        ...(addFile ? [{ id: 'file', icon: <Upload />, label: t('postFile.tile', { defaultValue: 'File' }), onClick: addFile }] : []),
      ];
      return (
        <>
          <Who />
          {state.showTitle && <SlotHost name="title" />}
          <div className="cp-write" data-size="l"><SlotHost name="words" /></div>
          {state.postFile && <SlotHost name="media" />}
          {quoted}
          {extras}
          <SlotHost name="tools" />
          {!state.postFile && <div className="cp-add-row" data-quoting={quoting || undefined}>
            {add.map((a) => <button key={a.id} type="button" className="cp-drop" onClick={a.onClick}>{a.icon}{a.label}</button>)}
            <div className="cp-drop cp-add-gif">
              <EmojiGifPicker
                startTab="gif"
                triggerText="GIF"
                triggerLabel={t('createPage.gif', { defaultValue: 'GIF' })}
                onEmojiSelect={actions.insertEmoji}
                onGifSelect={actions.insertGif}
                triggerClassName="cp-add-trigger"
              />
              {t('createPage.gifHint', { defaultValue: 'Find a GIF' })}
            </div>
          </div>}
          {!quoting && !state.postFile && <DraftShelf drafts={drafts} onOpen={onOpenDrafts} onLoad={onLoadDraft} />}
        </>
      );
    }
  }
}

function Side({ type, form }: CreatePageProps) {
  const { state, actions } = form;
  const { pickFiles } = useComposerActions();
  const words = !!WORDS_LABEL[type];
  const cover = state.media[0];
  return (
    <>
      {(type === 'live' || type === 'stage') && <CoverCard cover={cover} stage={type === 'stage'} onPick={() => pickFiles('image')} onRemove={() => actions.removeMedia(0)} />}
      {type === 'video' && <SlotHost name="title" />}
      {type === 'article' && <SlotHost name="articleSide" className="cp-stack" />}
      {words && (
        <div className="cp-field cp-area">
          <SlotHost name="words" />
          <SlotHost name="tools" />
        </div>
      )}
      {(type === 'photos' || type === 'video') && state.media.length > 0 && <SlotHost name="sound" />}
      <SlotHost name="tiles" className="cp-tiles-host" />
      <div className="cp-end">
        <SlotHost name="progress" />
        <SlotHost name="plan" />
        <SlotHost name="end" />
      </div>
    </>
  );
}
