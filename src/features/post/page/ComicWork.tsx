/** The work area for a comic: the cover big, the other pages beside it, the card edge under them. */
import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Loader2, Type } from 'lucide-react';
import Add from '@/components/ui/cut-icons/add';
import Images from '@/components/ui/cut-icons/images';
import X from '@/components/ui/cut-icons/close';
import { COMIC_BORDERS, COMIC_BORDER_LABEL, type ComicBorder } from '@/lib/comic-borders';
import { formatCount } from '@/lib/format-count';
import '@/styles/comic.css';
import { ALT_TEXT_MAX } from '../components/AltTextEditor';
import type { MediaFile } from '../types';
import { Section } from './PageParts';

const CAPTION_MAX = 500;

interface ComicWorkProps {
  media: MediaFile[];
  limit: number;
  title: string;
  border: ComicBorder | null;
  onTitle: (title: string) => void;
  onBorder: (border: ComicBorder | null) => void;
  onAdd: (files: File[]) => void | Promise<void>;
  onReplace: (index: number, file: File) => void;
  onRemove: (index: number) => void;
  onMove: (from: number, to: number) => void;
  onCaption: (index: number, caption: string) => void;
  onAlt: (index: number, alt: string) => void;
}

export function ComicWork({ media, limit, title, border, onTitle, onBorder, onAdd, onReplace, onRemove, onMove, onCaption, onAlt }: ComicWorkProps) {
  const { t } = useTranslation();
  const adder = useRef<HTMLInputElement>(null);
  const swapper = useRef<HTMLInputElement>(null);
  const [at, setAt] = useState(0);
  const [drag, setDrag] = useState<number | null>(null);
  const [adding, setAdding] = useState(false);
  const [altOpen, setAltOpen] = useState(false);
  const pages = media.map((m, i) => ({ m, i })).filter(({ m }) => m.type === 'image');
  const picked = pages.find(({ i }) => i === at) ?? pages[0];
  const add = async (files: FileList | null) => {
    if (!files?.length) return;
    setAdding(true);
    try { await onAdd(Array.from(files)); } finally { setAdding(false); }
  };
  const card = ({ m, i }: (typeof pages)[number], n: number) => (
    <div
      key={m.preview}
      className="cp-page"
      data-comic
      data-comic-border={border ?? undefined}
      data-cover={n === 0 || undefined}
      data-picked={i === picked?.i || undefined}
      draggable
      onDragStart={() => setDrag(i)}
      onDragEnd={() => setDrag(null)}
      onDragOver={(e) => { if (drag !== null) { e.preventDefault(); e.stopPropagation(); } }}
      onDrop={(e) => { if (drag === null) return; e.preventDefault(); e.stopPropagation(); if (drag !== i) onMove(drag, i); setAt(i); setDrag(null); }}
    >
      <button type="button" onClick={() => setAt(i)} aria-pressed={i === picked?.i} aria-label={t('createPage.comic.page', { defaultValue: 'Page {{n}}', n: n + 1 })}>
        <img src={m.preview} alt={m.description || ''} />
        <span>{m.caption || t('createPage.comic.page', { defaultValue: 'Page {{n}}', n: n + 1 })}</span>
      </button>
      <button type="button" className="cp-media-close" data-keep-dark onClick={() => onRemove(i)} aria-label={t('comic.editor.remove', { defaultValue: 'Remove page' })}><X /></button>
    </div>
  );
  const adderTile = pages.length < limit && (
    <button type="button" className="cp-drop" onClick={() => adder.current?.click()} disabled={adding}>
      {adding ? <Loader2 className="animate-spin" /> : <Add />}
      {pages.length ? t('comic.editor.more', { defaultValue: 'Add more pages' }) : t('comic.editor.add', { defaultValue: 'Add comic pages' })}
      <small>{t('createPage.comic.room', { defaultValue: '{{total}} of {{limit}}', total: formatCount(pages.length), limit: formatCount(limit) })}</small>
    </button>
  );
  return (
    <>
      <input className="cp-h1" data-post-title value={title} maxLength={140} onChange={(e) => onTitle(e.target.value)} placeholder={t('createPage.comic.title', { defaultValue: 'Name your comic' })} aria-label={t('createPage.comic.title', { defaultValue: 'Name your comic' })} />
      {pages.length ? (
        <>
          <div className="cp-comic">
            <div>{card(pages[0], 0)}</div>
            <div>{pages.slice(1).map((p, i) => card(p, i + 1))}{adderTile}</div>
          </div>
          {picked && (
            <div className="cp-field cp-comic-edit">
              <Type />
              {altOpen ? (
                <input key={`alt-${picked.m.preview}`} defaultValue={picked.m.description ?? ''} maxLength={ALT_TEXT_MAX} onBlur={(e) => onAlt(picked.i, e.target.value)} placeholder={t('comic.editor.alt', { defaultValue: 'Alt text: what the page shows' })} aria-label={t('comic.editor.alt', { defaultValue: 'Alt text: what the page shows' })} />
              ) : (
                <input value={picked.m.caption ?? ''} maxLength={CAPTION_MAX} onChange={(e) => onCaption(picked.i, e.target.value)} placeholder={t('comic.editor.caption', { defaultValue: 'Caption for this page' })} aria-label={t('comic.editor.caption', { defaultValue: 'Caption for this page' })} />
              )}
              <button type="button" className="cp-btn cp-small" aria-pressed={altOpen} onClick={() => setAltOpen((v) => !v)}>{t('createPage.edit.alt', { defaultValue: 'Alt text' })}</button>
              <button type="button" className="cp-btn cp-small" onClick={() => swapper.current?.click()}><Images />{t('createPage.edit.swap', { defaultValue: 'Swap' })}</button>
            </div>
          )}
          {pages.length > 1 && <p className="cp-note">{t('comic.editor.order', { defaultValue: 'Drag to reorder. Page 1 is the cover.' })}</p>}
        </>
      ) : <div className="cp-comic-empty">{adderTile}</div>}
      <Section title={t('comicBorder.title')} hint={t('createPage.comic.every', { defaultValue: 'Shows on every page' })}>
        <div className="cp-edges" role="radiogroup" aria-label={t('comicBorder.title')}>
          {[null, ...COMIC_BORDERS].map((option) => (
            <button key={option ?? 'theme'} type="button" role="radio" aria-checked={option === border} onClick={() => onBorder(option)}>
              <span data-comic data-comic-border={option ?? undefined}><i /></span>
              {t(`comicBorder.${option ? COMIC_BORDER_LABEL[option] : 'theme'}`)}
            </button>
          ))}
        </div>
      </Section>
      <input ref={adder} type="file" accept="image/*" multiple hidden onChange={(e) => { void add(e.target.files); e.target.value = ''; }} />
      <input ref={swapper} type="file" accept="image/*" hidden onChange={(e) => { const file = e.target.files?.[0]; e.target.value = ''; if (file && picked) onReplace(picked.i, file); }} />
    </>
  );
}
