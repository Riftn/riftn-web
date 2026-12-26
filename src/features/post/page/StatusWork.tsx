/** Status on the create post page: the words big over your backdrop, and how it will sit in Messages. */
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import Music from '@/components/ui/cut-icons/music';
import MapPin from '@/components/ui/cut-icons/location';
import Images from '@/components/ui/cut-icons/images';
import Team from '@/components/ui/cut-icons/team';
import X from '@/components/ui/cut-icons/close';
import { EmojiGifPicker } from '@/components/app/chat/EmojiGifPicker';
import { BACKDROP_KEYS, BACKDROPS, Backdrop, StatusSong, refreshNotes, songFrom, useNotes, wordSize } from '@/components/app/chat/NotesRow';
import { NOTE_LOCATION_MAX, NOTE_TEXT_MAX, isNoteGif, putNote, type NoteInput } from '@/lib/api/dehub/notes';
import type { StoryAuthor, StorySong } from '@/lib/api/dehub/stories';
import { buildAvatarUrl } from '@/lib/media-url';
import { SoundPicker } from '../components/SoundPicker';
import { Section } from './PageParts';

export default function StatusWork({ me, onDone }: { me: StoryAuthor; onDone: () => void }) {
  const { t } = useTranslation();
  const mine = useNotes({ refreshOnStart: true })?.mine?.note ?? null;
  const [text, setText] = useState('');
  const [location, setLocation] = useState('');
  const [placeOpen, setPlaceOpen] = useState(false);
  const [gifUrl, setGifUrl] = useState<string | null>(null);
  const [song, setSong] = useState<StorySong | null>(null);
  const [background, setBackground] = useState<string>('photo');
  const [soundOpen, setSoundOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const area = useRef<HTMLTextAreaElement>(null);
  const place = useRef<HTMLInputElement>(null);
  const size = wordSize(text || 'Share a thought');
  useEffect(() => {
    const el = area.current;
    if (!el) return;
    el.style.height = '0px';
    el.style.height = `${el.scrollHeight}px`;
  }, [text, size]);
  useEffect(() => { if (placeOpen) place.current?.focus(); }, [placeOpen]);
  const avatar = buildAvatarUrl(me.address, me.avatarImageUrl, 200);
  const name = me.displayName || me.username || '';
  const empty = !text.trim() && !location.trim() && !gifUrl && !song;
  const share = () => {
    if (empty || saving) return;
    setSaving(true);
    putNote({
      ...(text.trim() && { text: text.trim() }),
      ...(location.trim() && { location: location.trim() }),
      ...(gifUrl && { gifUrl }),
      ...(song && { song }),
      ...(background !== 'photo' && { background }),
    } as NoteInput)
      .then(() => { refreshNotes(); toast.success(t('notes.shared', { defaultValue: 'Your status is up for 24 hours' })); onDone(); })
      .catch(() => toast.error(t('notes.failed', { defaultValue: "Your status didn't go up. Try again." })))
      .finally(() => setSaving(false));
  };
  const face = avatar ? <img src={avatar} alt="" /> : <b>{name.charAt(0).toUpperCase()}</b>;
  const quick = [
    t('createPage.status.quick.call', { defaultValue: 'On a call' }),
    t('createPage.status.quick.out', { defaultValue: 'Out walking' }),
    t('createPage.status.quick.live', { defaultValue: 'Live tonight' }),
    t('createPage.status.quick.deep', { defaultValue: 'Deep work' }),
    t('createPage.status.quick.monday', { defaultValue: 'Back Monday' }),
    t('createPage.status.quick.ask', { defaultValue: 'Ask me anything' }),
  ];
  const line = text.trim() || (song ? song.title : location.trim());

  return (
    <div className="cp-grid" data-create-status>
      <div className="cp-work">
        <div className="cp-media cp-status" data-keep-dark>
          <Backdrop author={me} background={background} />
          <div className="cp-status-in">
            {gifUrl && (
              <span className="cp-status-gif"><img src={gifUrl} alt="" />
                <button type="button" className="cp-media-close" onClick={() => setGifUrl(null)} aria-label={t('notes.removeGif', { defaultValue: 'Remove GIF' })}><X /></button></span>
            )}
            <div className="cp-status-cloud">
              <textarea
                ref={area}
                autoFocus
                rows={1}
                value={text}
                maxLength={NOTE_TEXT_MAX}
                style={{ fontSize: size }}
                onChange={(e) => setText(e.target.value.replace(/\n/g, ' '))}
                onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); share(); } }}
                placeholder={t('notes.placeholder', { defaultValue: 'Share a thought…' })}
                aria-label={t('notes.placeholder', { defaultValue: 'Share a thought…' })}
              />
            </div>
            <i className="cp-status-dot" /><i className="cp-status-dot" />
            <span className="cp-status-face">{face}</span>
            <div className="cp-status-meta">
              {song && <StatusSong song={song} />}
              {(placeOpen || location) && (
                <label><MapPin /><input ref={place} value={location} maxLength={NOTE_LOCATION_MAX} onChange={(e) => setLocation(e.target.value)} placeholder={t('notes.placePlaceholder', { defaultValue: 'Where are you?' })} aria-label={t('notes.place', { defaultValue: 'Place' })} /></label>
              )}
            </div>
          </div>
          <span className="cp-status-left">{t('createPage.status.used', { defaultValue: '{{used}} of {{max}}', used: text.length, max: NOTE_TEXT_MAX })}</span>
        </div>
        <div className="cp-four">
          <div className="cp-field cp-add">
            <button type="button" onClick={() => setSoundOpen(true)}><Music /><b>{t('notes.song', { defaultValue: 'Song' })}</b><i>{song?.title ?? t('createPage.addOne', { defaultValue: 'Add one' })}</i></button>
            {song && <button type="button" className="cp-tool" onClick={() => setSong(null)} aria-label={t('notes.removeSong', { defaultValue: 'Remove song' })}><X /></button>}
          </div>
          <div className="cp-field cp-add">
            <button type="button" onClick={() => { setPlaceOpen(true); place.current?.focus(); }}><MapPin /><b>{t('notes.place', { defaultValue: 'Place' })}</b><i>{location.trim() || t('createPage.addOne', { defaultValue: 'Add one' })}</i></button>
            {(placeOpen || location) && <button type="button" className="cp-tool" onClick={() => { setLocation(''); setPlaceOpen(false); }} aria-label={t('notes.removePlace', { defaultValue: 'Remove place' })}><X /></button>}
          </div>
          <div className="cp-field cp-add cp-add-gif">
            <EmojiGifPicker
              startTab="gif"
              triggerLabel={t('createPage.status.gif', { defaultValue: 'GIF and emoji' })}
              onEmojiSelect={(emoji) => setText((v) => (v + emoji).slice(0, NOTE_TEXT_MAX))}
              onGifSelect={(url) => {
                if (isNoteGif(url)) setGifUrl(url);
                else toast.error(t('notes.gifHost', { defaultValue: 'Pick a GIF from the GIF tab for statuses.' }));
              }}
              triggerClassName="cp-add-trigger"
            />
            <b>{t('createPage.status.gif', { defaultValue: 'GIF and emoji' })}</b><i>{gifUrl ? t('createPage.status.added', { defaultValue: 'Added' }) : t('createPage.addOne', { defaultValue: 'Add one' })}</i>
          </div>
          <div className="cp-field cp-add">
            <button type="button" aria-pressed={background === 'photo'} onClick={() => setBackground('photo')}><Images /><b>{t('notes.yourPhoto', { defaultValue: 'Your photo' })}</b><i>{t('createPage.status.photo', { defaultValue: 'Profile picture' })}</i></button>
          </div>
        </div>
        <Section title={t('notes.background', { defaultValue: 'Background' })}>
          <div className="cp-backdrops" role="radiogroup" aria-label={t('notes.background', { defaultValue: 'Background' })}>
            {BACKDROP_KEYS.map((key) => (
              <button key={key} type="button" role="radio" aria-checked={background === key} aria-label={key === 'photo' ? t('notes.yourPhoto', { defaultValue: 'Your photo' }) : key} className="cp-media" onClick={() => setBackground(key)} style={key === 'photo' ? undefined : { background: BACKDROPS[key] }}>
                {key === 'photo' && avatar && <img src={avatar} alt="" />}
              </button>
            ))}
          </div>
        </Section>
      </div>
      <aside className="cp-side">
        <Section title={t('createPage.status.where', { defaultValue: 'Where it shows' })} hint={t('createPage.status.day', { defaultValue: 'Up for 24 hours' })}>
          <div className="cp-field cp-status-row">
            <div><em data-empty={!line || undefined}>{line || t('notes.whatsUp', { defaultValue: 'What’s up?' })}</em><span>{gifUrl ? <img src={gifUrl} alt="" /> : face}</span><b>{name}</b></div>
            <div aria-hidden><em data-hidden /><span /><b /></div>
            <div aria-hidden><em data-hidden /><span /><b /></div>
          </div>
          <p className="cp-note">{t('createPage.status.sits', { defaultValue: 'It sits over your picture at the top of Messages.' })}</p>
        </Section>
        <div className="cp-field cp-line">
          <Team /><span><b>{t('createPage.status.who', { defaultValue: 'People who follow you' })}</b><i>{t('createPage.status.only', { defaultValue: 'Only they can see it' })}</i></span>
        </div>
        <Section title={t('createPage.status.quicker', { defaultValue: 'Say it quicker' })}>
          <div className="cp-chips">{quick.map((q) => <button key={q} type="button" className="cp-btn cp-small" onClick={() => { setText(q); area.current?.focus(); }}>{q}</button>)}</div>
        </Section>
        <div className="cp-end">
          {mine && <p className="cp-note">{t('createPage.status.replaces', { defaultValue: 'This takes the place of the status you have up now.' })}</p>}
          <button type="button" className="cp-btn cp-main" data-contrast-solid="" onClick={share} disabled={empty || saving} aria-busy={saving}>{saving && <Loader2 className="animate-spin" />}{t('createPage.status.share', { defaultValue: 'Share status' })}</button>
        </div>
      </aside>
      {soundOpen && (
        <SoundPicker isOpen onClose={() => setSoundOpen(false)} onSelect={(sound) => { const next = songFrom(sound); if (next) setSong(next); setSoundOpen(false); }} clipSeconds={30} />
      )}
    </div>
  );
}
