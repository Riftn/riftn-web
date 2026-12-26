import { useVoiceSampleRecorder } from '@/hooks/use-voice-sample-recorder';
import { useTranslation as _useCopy } from 'react-i18next';
import { useSurfaceDraft } from '@/hooks/use-surface-draft';
import { useState, useRef } from 'react';
import { Loader2, Square } from "lucide-react";
import Upload from "@/components/ui/cut-icons/upload";

import Mic from "@/components/ui/cut-icons/mic";
import X from "@/components/ui/cut-icons/close";

import { Drawer, DrawerContent, DrawerHeader, DrawerTitle } from '@/components/ui/drawer';
import { Input } from '@/components/ui/input';
import { KitButton } from '@/components/app/page-kit/PageKit';
import { toast } from 'sonner';
import { useAuth } from '@/contexts/AuthContext';
import { supabase } from '@/integrations/supabase/client';
import { withWalletHeader } from '@/lib/supabase-wallet-client';
import { dehubAuthHeaders } from '@/lib/ai-invoke';

/** A clone made from less than this sounds little like the person. */
const MIN_SECONDS = 30;

interface VoiceTrainingDrawerProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSuccess: () => void;
  /** If provided, user is using their own API key (non-whale flow) */
  customApiKey?: string;
}

export function VoiceTrainingDrawer({ open, onOpenChange, onSuccess, customApiKey }: VoiceTrainingDrawerProps) {
  const { t: _copy, t } = _useCopy();
  const { walletAddress } = useAuth();
  const [voiceName, setVoiceName] = useSurfaceDraft("components/app/shared/VoiceTrainingDrawer.tsx:voiceName", '');
  const [audioFile, setAudioFile] = useState<File | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const { recording: isRecording, seconds: recordingTime, startRecording, stopRecording } =
    useVoiceSampleRecorder(open, setAudioFile, () => {
      toast.error(_copy("copy.a754a5c36acf", { defaultValue: "Could not access microphone" }));
    });

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      if (file.size > 10 * 1024 * 1024) {
        toast.error(_copy("copy.a6e84aa6baa7", { defaultValue: "File too large. Max 10MB." }));
        return;
      }
      setAudioFile(file);
    }
  };

  const handleSubmit = async () => {
    if (!voiceName.trim() || !audioFile || !walletAddress) return;
    setIsSubmitting(true);
    try {
      const formData = new FormData();
      formData.append('name', voiceName.trim());
      formData.append('file', audioFile);
      formData.append('walletAddress', walletAddress);
      if (customApiKey) {
        formData.append('customApiKey', customApiKey);
      }

      const res = await fetch(
        `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/elevenlabs-clone-voice`,
        {
          method: 'POST',
          headers: {
            apikey: import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY,
            Authorization: `Bearer ${import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY}`,
            // The function takes the wallet off the verified Riftn token now,
            // not off x-wallet-address — that header was the whole guard, and
            // it is a string anyone can set.
            ...dehubAuthHeaders(),
          },
          body: formData,
        }
      );

      if (!res.ok) {
        const err = await res.json().catch(() => ({ error: _copy("copy.7f490a2dcdaa", { defaultValue: "Clone failed" }) }));
        throw new Error(err.error || _copy("copy.9f818b7609a5", { defaultValue: "Voice cloning failed" }));
      }

      const data = await res.json();

      // Save to custom_voices table
      const { error: dbError } = await withWalletHeader(
        supabase.from('custom_voices').insert({
          wallet_address: walletAddress,
          elevenlabs_voice_id: data.voice_id,
          name: voiceName.trim(),
        } as any),
        walletAddress
      );

      if (dbError) throw dbError;

      toast.success(_copy("copy.318bf40b1931", { defaultValue: "Voice cloned" }));
      setVoiceName.complete(voiceName, '');
      setAudioFile(null);
      onSuccess();
      onOpenChange(false);
    } catch (err: any) {
      console.error('Voice clone error:', err);
      toast.error(err.message || _copy("copy.1efd290efaf9", { defaultValue: "Failed to clone voice" }));
    } finally {
      setIsSubmitting(false);
    }
  };

  const formatTime = (s: number) => `${Math.floor(s / 60)}:${(s % 60).toString().padStart(2, '0')}`;

  return (
    <Drawer open={open} onOpenChange={onOpenChange}>
      <DrawerContent column className="bg-black/90 border-white/10 text-white max-h-[85dvh]">
        <DrawerHeader className="flex items-center justify-between">
          <DrawerTitle className="text-white">{_copy("copy.e509c6ee6d41", { defaultValue: "Train custom voice" })}</DrawerTitle>
          <button type="button" onClick={() => onOpenChange(false)} aria-label={t('common.close')} className="flex h-9 w-9 items-center justify-center rounded-lg hover:bg-white/10">
            <X className="h-5 w-5 text-white/60" />
          </button>
        </DrawerHeader>

        <div className="space-y-4 px-4 pb-6">
          <Input
            value={voiceName}
            onChange={(e) => setVoiceName(e.target.value)}
            placeholder={_copy("copy.24ac09dba321", { defaultValue: "Voice name" })}
            aria-label={_copy("copy.24ac09dba321", { defaultValue: "Voice name" })}
            maxLength={50}
          />

          {/* One line, one height, whatever is happening: choosing, recording or done. */}
          <div className="flex h-[42px] items-center gap-3">
            {audioFile ? (
              <>
                <Mic className="h-4 w-4 shrink-0 text-white/60" />
                <p className="min-w-0 flex-1 truncate text-sm text-white">{audioFile.name}</p>
                <button type="button" onClick={() => setAudioFile(null)} aria-label={t('common.remove')} className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg hover:bg-white/10">
                  <X className="h-4 w-4 text-white/60" />
                </button>
              </>
            ) : isRecording ? (
              <>
                <span aria-hidden className="h-2 w-2 shrink-0 animate-pulse rounded-full bg-red-500" />
                <p className="min-w-0 flex-1 truncate text-sm tabular-nums text-white">
                  {formatTime(recordingTime)}
                  {recordingTime < MIN_SECONDS && (
                    <span className="ml-2 text-white/60">{t('stages.voiceSampleMore', { seconds: MIN_SECONDS - recordingTime })}</span>
                  )}
                </p>
                <KitButton variant="quiet" onClick={stopRecording} disabled={recordingTime < 10}>
                  <Square className="h-3.5 w-3.5" />{t('stages.stop')}
                </KitButton>
              </>
            ) : (
              <>
                <KitButton variant="quiet" className="flex-1" onClick={startRecording}>
                  <Mic className="h-4 w-4" />{_copy("copy.30636c88c4be", { defaultValue: " Record" })}
                </KitButton>
                <KitButton variant="quiet" className="flex-1" onClick={() => fileInputRef.current?.click()}>
                  <Upload className="h-4 w-4" />{_copy("copy.5b29a16b0c62", { defaultValue: " Upload" })}
                </KitButton>
              </>
            )}
          </div>
          <input ref={fileInputRef} type="file" accept="audio/*" onChange={handleFileUpload} className="hidden" />
          <p className="text-xs leading-relaxed text-white/60">
            {t('stages.voiceSampleHint')}
            {customApiKey && <> {_copy("copy.b917990c8592", { defaultValue: "Using your personal ElevenLabs API key" })}</>}
          </p>

          <KitButton onClick={handleSubmit} disabled={!voiceName.trim() || !audioFile || isSubmitting} aria-busy={isSubmitting} className="w-full">
            {isSubmitting && <Loader2 className="h-4 w-4 animate-spin" />}
            {_copy("copy.e589cec290be", { defaultValue: "Clone voice" })}
          </KitButton>
        </div>
      </DrawerContent>
    </Drawer>
  );
}
