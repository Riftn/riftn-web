import { PageRowsLoading } from '@/components/app/page-kit/PageRowsLoading';
import { useTranslation as _useCopy } from 'react-i18next';
import { useSurfaceDraft } from '@/hooks/use-surface-draft';
import { useState, useRef, useEffect, useCallback } from 'react';
import { Square } from "lucide-react";
import Trash2 from "@/components/ui/cut-icons/delete";

import Search from "@/components/ui/cut-icons/search";
import Play from "@/components/ui/cut-icons/play";
import Mic from "@/components/ui/cut-icons/mic";

import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';
import { toast } from 'sonner';
import { useCustomVoices } from '@/hooks/use-custom-voices';
import { AppState } from '@/components/app/AppState';
import { LoadFailed } from '@/components/app/LoadFailed';

interface VoiceOption {
  voice_id: string;
  name: string;
  description: string;
  labels: Record<string, string>;
  preview_url: string | null;
}

interface ElevenLabsVoicePickerProps {
  selectedVoiceId: string;
  onSelect: (voiceId: string) => void;
  onTrainVoice?: () => void;
  /** If true, play preview locally instead of injecting into a channel */
  localPreview?: boolean;
  className?: string;
}

const ROW = 'flex items-center gap-1 rounded-lg pl-2';
const CHOSEN = 'bg-white/10';

export function ElevenLabsVoicePicker({
  selectedVoiceId,
  onSelect,
  onTrainVoice,
  localPreview = true,
  className,
}: ElevenLabsVoicePickerProps) {
  const { t: _copy, t } = _useCopy();
  const [search, setSearch] = useSurfaceDraft("components/app/shared/ElevenLabsVoicePicker.tsx:search", '');
  const [voices, setVoices] = useState<VoiceOption[]>([]);
  const [isLoadingVoices, setIsLoadingVoices] = useState(true);
  const [voicesFailed, setVoicesFailed] = useState(false);
  const [previewingId, setPreviewingId] = useState<string | null>(null);
  const previewAudioRef = useRef<HTMLAudioElement | null>(null);
  const debounceRef = useRef<ReturnType<typeof setTimeout>>();
  const { voices: customVoices, isLoading: isLoadingCustom, deleteVoice } = useCustomVoices();

  const fetchVoices = useCallback(async (query: string) => {
    setIsLoadingVoices(true);
    setVoicesFailed(false);
    try {
      const params = new URLSearchParams({ page_size: '30' });
      if (query.trim()) params.set('search', query.trim());

      const res = await fetch(
        `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/elevenlabs-voices?${params}`,
        {
          headers: {
            apikey: import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY,
            Authorization: `Bearer ${import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY}`,
          },
        }
      );
      if (!res.ok) throw new Error('Failed to fetch voices');
      const data = await res.json();
      setVoices(data.voices || []);
    } catch (err) {
      console.error('Voice fetch error:', err);
      setVoicesFailed(true);
    } finally {
      setIsLoadingVoices(false);
    }
  }, []);

  useEffect(() => { fetchVoices(''); }, []);

  useEffect(() => {
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => fetchVoices(search), 400);
    return () => { if (debounceRef.current) clearTimeout(debounceRef.current); };
  }, [search]);

  const stopPreview = () => {
    if (previewAudioRef.current) {
      previewAudioRef.current.pause();
      previewAudioRef.current = null;
    }
    setPreviewingId(null);
  };

  const handlePreview = async (previewUrl: string, voiceId: string) => {
    stopPreview();
    if (previewingId === voiceId) return;
    if (!previewUrl) return;
    setPreviewingId(voiceId);
    try {
      const audio = new Audio(previewUrl);
      previewAudioRef.current = audio;
      audio.onended = () => setPreviewingId(null);
      audio.onerror = () => setPreviewingId(null);
      await audio.play();
    } catch {
      toast.error(_copy("copy.914096f5d8f8", { defaultValue: "Could not play preview" }));
      setPreviewingId(null);
    }
  };

  const getLabel = (voice: VoiceOption) => {
    const parts: string[] = [];
    if (voice.labels.descriptive) parts.push(voice.labels.descriptive);
    if (voice.labels.accent) parts.push(voice.labels.accent);
    if (voice.labels.gender) parts.push(voice.labels.gender);
    return parts.join(' · ');
  };

  useEffect(() => {
    return () => stopPreview();
  }, []);

  return (
    <div className={cn('space-y-2', className)}>
      {/* Search */}
      <div className="relative">
        <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500" />
        <Input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder={_copy("copy.7a5608f9e9c9", { defaultValue: "Search voices..." })}
          className="h-9 pl-9"
        />
      </div>

      {/* Voice list */}
      <div className="h-[180px] overflow-y-auto scrollbar-none">
        {/* Custom Voices Section */}
        {customVoices.length > 0 && (
          <>
            <div className="px-2 py-1 text-xs text-zinc-400">{_copy("copy.be8f8a642bb2", { defaultValue: "Your voices" })}</div>
            {customVoices.map((cv) => (
              <div key={cv.id} className={cn(ROW, selectedVoiceId === cv.elevenlabs_voice_id && CHOSEN)}>
                <button
                  type="button"
                  aria-pressed={selectedVoiceId === cv.elevenlabs_voice_id}
                  onClick={() => onSelect(cv.elevenlabs_voice_id)}
                  className="min-w-0 flex-1 truncate py-2 text-left text-sm font-medium text-white"
                >
                  {cv.name}
                </button>
                <button
                  type="button"
                  aria-label={t('common.delete')}
                  onClick={() => deleteVoice(cv.id)}
                  className="grid h-9 w-9 shrink-0 place-items-center text-zinc-400 hover:text-red-400"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            ))}
            <div className="px-2 pb-1 pt-3 text-xs text-zinc-400">{_copy("copy.63d8281c7753", { defaultValue: "ElevenLabs library" })}</div>
          </>
        )}

        {/* ElevenLabs Library */}
        {isLoadingVoices && voices.length === 0 ? (
          <PageRowsLoading rows={6} bare noTail className="px-2.5 py-2" />
        ) : voices.length === 0 && voicesFailed ? (
          <LoadFailed onRetry={() => fetchVoices(search)} />
        ) : voices.length === 0 ? (
          <AppState icon="search" title={_copy("copy.78da576e6550", { defaultValue: "No voices found" })} kind="search-empty" size="compact" />
        ) : (
          voices.map((voice) => (
            <div key={voice.voice_id} className={cn(ROW, selectedVoiceId === voice.voice_id && CHOSEN)}>
              <button
                type="button"
                aria-pressed={selectedVoiceId === voice.voice_id}
                onClick={() => onSelect(voice.voice_id)}
                className="min-w-0 flex-1 py-1.5 text-left"
              >
                <span className="block truncate text-sm font-medium text-white">{voice.name.split(' - ')[0]}</span>
                <span className="block truncate text-xs text-zinc-400">{getLabel(voice)}</span>
              </button>
              {voice.preview_url && (
                <button
                  type="button"
                  aria-label={previewingId === voice.voice_id ? t('music.pause') : t('common.play')}
                  onClick={() => handlePreview(voice.preview_url!, voice.voice_id)}
                  className="grid h-9 w-9 shrink-0 place-items-center text-zinc-400 hover:text-white"
                >
                  {previewingId === voice.voice_id ? <Square className="h-4 w-4" /> : <Play className="h-4 w-4" />}
                </button>
              )}
            </div>
          ))
        )}
      </div>

      {/* Train Custom Voice Button */}
      {onTrainVoice && (
        <button
          onClick={onTrainVoice}
          className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-xs text-white/70 hover:text-white transition-all"
        >
          <Mic className="w-3.5 h-3.5" />{_copy("copy.e509c6ee6d41", { defaultValue: "Train custom voice" })}</button>
      )}
    </div>
  );
}
