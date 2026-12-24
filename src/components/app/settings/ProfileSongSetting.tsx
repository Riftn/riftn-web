import { useContext, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { useQueryClient } from '@tanstack/react-query';
import { Music2 } from 'lucide-react';
import { AuthContext } from '@/contexts/AuthContext';
import { getAccountInfo, updateProfile } from '@/lib/api/dehub';
import { Switch } from '@/components/ui/switch';
import { SoundPicker } from '@/features/post/components/SoundPicker';
import { ProfileSongRow } from '@/components/app/profile/ProfileSong';
import {
  PROFILE_SONG_KEY,
  profileSongFromSound,
  profileSongPartLabel,
  readProfileSong,
  withProfileSong,
  type ProfileSong,
} from '@/lib/profile-song';
import { SettingInfo } from './SettingInfo';
import { SettingsButton, SettingsRow } from './SettingsRow';

/**
 * Settings > Profile > Profile song: one song under your bio. Pick it with the
 * same song picker as posts (free songs and your uploads), choose the part,
 * and whether it plays by itself when people open your profile.
 *
 * Saves on its own, merged into a fresh copy of `customs` so no other setting
 * is lost (the server replaces the whole blob).
 */
export function ProfileSongSetting({ previewSong }: { /** State gallery: show this song, save nothing. */ previewSong?: ProfileSong | null } = {}) {
  const { t } = useTranslation();
  const auth = useContext(AuthContext);
  const address = auth?.user?.address;
  const queryClient = useQueryClient();
  const preview = previewSong !== undefined;
  const [song, setSong] = useState<ProfileSong | null | undefined>(preview ? previewSong : undefined);
  const [saving, setSaving] = useState(false);
  const [pickerOpen, setPickerOpen] = useState(false);

  useEffect(() => {
    if (preview || !address) return;
    let cancelled = false;
    getAccountInfo(address)
      .then((info) => { if (!cancelled) setSong(readProfileSong(info?.customs as Record<string, unknown> | undefined)); })
      .catch(() => { if (!cancelled) setSong(null); });
    return () => { cancelled = true; };
  }, [address, preview]);

  if (!address && !preview) return null;

  const save = async (next: ProfileSong | null, done?: string) => {
    const before = song;
    setSong(next);
    if (preview || !address) return;
    setSaving(true);
    try {
      const info = await getAccountInfo(address);
      const merged = withProfileSong(info?.customs as Record<string, unknown> | undefined, next);
      // Removing says so out loud: the server keeps a song an older copy of
      // customs merely left out, so only an explicit "" clears it.
      await updateProfile({ customs: next ? merged : { [PROFILE_SONG_KEY]: '', ...merged } });
      auth?.patchUser?.({ customs: merged } as never);
      void queryClient.invalidateQueries({ queryKey: ['dehub-profile'] });
      if (done) toast.success(done);
    } catch {
      setSong(before);
      toast.error(t('profileSong.saveFailed', 'Could not save your profile song. Try again.'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div data-setting-anchor="profile-song" data-profile-song-setting className="space-y-3">
      <SettingsRow
        icon={<Music2 />}
        title={t('profileSong.title', 'Profile song')}
        info={<p>{t('profileSong.hint', 'A song under your bio. People tap it to listen.')}</p>}
        action={song ? null : (
          <SettingsButton data-profile-song-add disabled={song === undefined || saving} onClick={() => setPickerOpen(true)}>
            {t('profileSong.add', 'Add a song')}
          </SettingsButton>
        )}
      />

      {song ? (
        <div className="space-y-3 ps-8">
          <ProfileSongRow song={song} isOwn autoStart={false} />
          <p className="text-sm text-zinc-500">{t('profileSong.part', { defaultValue: 'Plays {{part}}', part: profileSongPartLabel(song) })}</p>
          <div className="flex min-h-9 items-center justify-between gap-4">
            <span className="flex min-w-0 items-center gap-1.5 text-sm text-white">
              <label htmlFor="settings-profile-song-autoplay" className="min-w-0">
                {t('profileSong.autoplay', 'Play when people visit')}
              </label>
              <SettingInfo label={t('profileSong.autoplay', 'Play when people visit')}>
                <p>{t('profileSong.autoplayHint', 'Fades in softly when someone opens your profile. They can stop it with one tap.')}</p>
              </SettingInfo>
            </span>
            <Switch
              id="settings-profile-song-autoplay"
              checked={song.autoplay}
              disabled={saving}
              onCheckedChange={(on) => void save({ ...song, autoplay: on })}
            />
          </div>
          <div className="flex flex-wrap gap-x-4 gap-y-2">
            <SettingsButton disabled={saving} onClick={() => setPickerOpen(true)}>
              {t('profileSong.change', 'Change song')}
            </SettingsButton>
            <SettingsButton disabled={saving} onClick={() => void save(null, t('profileSong.removed', 'Profile song removed'))}>
              {t('profileSong.remove', 'Remove')}
            </SettingsButton>
          </div>
        </div>
      ) : null}

      {pickerOpen && (
        <SoundPicker
          freePart
          isOpen={pickerOpen}
          profileSongUploadWallet={preview ? undefined : address}
          onClose={() => setPickerOpen(false)}
          onSelect={(sound) => {
            setPickerOpen(false);
            const next = profileSongFromSound(sound, song ? song.autoplay : true);
            if (!next) {
              toast.error(t('profileSong.cantUse', "That song can't be used on a profile. Try another one."));
              return;
            }
            void save(next, t('profileSong.saved', 'Profile song saved'));
          }}
        />
      )}
    </div>
  );
}
