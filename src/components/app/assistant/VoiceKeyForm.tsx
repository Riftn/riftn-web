import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Input } from '@/components/ui/input';
import { KitButton } from '@/components/app/page-kit/PageKit';

/** Where the person's own ElevenLabs key is kept, on this device only. */
const VOICE_KEY_STORAGE = 'dehub-custom-elevenlabs-key';

/** Asks for the person's own ElevenLabs key, when their badge does not include voice cloning. */
export function VoiceKeyForm({ onSaved }: { onSaved: (key: string) => void }) {
  const { t } = useTranslation();
  const [value, setValue] = useState('');
  const key = value.trim();
  return (
    <form
      className="space-y-3"
      onSubmit={(e) => {
        e.preventDefault();
        if (!key) return;
        localStorage.setItem(VOICE_KEY_STORAGE, key);
        onSaved(key);
      }}
    >
      <p className="text-sm leading-relaxed text-white/70">
        {t('stages.voiceCloningFree')} {t('stages.voiceCloningByo')}{' '}
        <a href="https://elevenlabs.io" target="_blank" rel="noopener noreferrer" className="text-white underline">elevenlabs.io</a>
      </p>
      <Input
        type="password"
        autoComplete="off"
        value={value}
        onChange={(e) => setValue(e.target.value)}
        aria-label={t('stages.elevenLabsApiKey')}
        placeholder={t('stages.elevenLabsApiKey')}
      />
      <p className="text-xs leading-relaxed text-white/60">{t('stages.keyStoredLocally')}</p>
      <KitButton type="submit" disabled={!key} className="w-full">{t('stages.continue')}</KitButton>
    </form>
  );
}
