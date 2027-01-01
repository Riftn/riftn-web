import { useTranslation as _useCopy } from 'react-i18next';
import { useState, useRef, useCallback, useEffect } from 'react';
import { Button } from '@/components/ui/button';
import { Square, Trash2 } from "lucide-react";
import Send from "@/components/ui/cut-icons/send";
import Mic from "@/components/ui/cut-icons/mic";

import { cn } from '@/lib/utils';
import { toast } from 'sonner';
import { LiveMicBars } from '@/components/app/audio/LiveMicBars';
import { createVoiceRecorder, voiceRecordingBlob, VOICE_RECORDING_SECONDS } from '@/lib/voice-recording';

interface VoiceRecorderProps {
  onRecordingComplete: (audioBlob: Blob, duration: number) => void;
  disabled?: boolean;
  maxDuration?: number;
  triggerLabel?: string;
  triggerClassName?: string;
  /** Words beside the microphone, for a button that isn't only an icon. */
  triggerText?: string;
  hideTrigger?: boolean;
  /** Told when a recording starts and when it ends. */
  onRecordingChange?: (recording: boolean) => void;
}

export function VoiceRecorder({ onRecordingComplete, disabled, triggerLabel, triggerClassName, triggerText, hideTrigger, maxDuration = VOICE_RECORDING_SECONDS, onRecordingChange }: VoiceRecorderProps) {
  const { t: _copy } = _useCopy();
  const [armed, setArmed] = useState(false);
  useEffect(() => {
    if (!armed) return;
    if (disabled || hideTrigger) { setArmed(false); return; }
    const timer = window.setTimeout(() => setArmed(false), 2000);
    return () => window.clearTimeout(timer);
  }, [armed, disabled, hideTrigger]);
  const [isRecording, setIsRecording] = useState(false);
  const recordingChange = useRef(onRecordingChange);
  recordingChange.current = onRecordingChange;
  useEffect(() => {
    if (!isRecording) return;
    recordingChange.current?.(true);
    return () => recordingChange.current?.(false);
  }, [isRecording]);
  const [recordingDuration, setRecordingDuration] = useState(0);
  /** A take that ran to the limit waits here: nothing sends by itself. */
  const [full, setFull] = useState<{ blob: Blob; duration: number } | null>(null);
  const atLimitRef = useRef(false);
  const [liveStream, setLiveStream] = useState<MediaStream | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<NodeJS.Timeout | null>(null);
  const startTimeRef = useRef<number>(0);
  const startingRef = useRef(false);
  const mountedRef = useRef(false);
  const completeRef = useRef(onRecordingComplete);
  completeRef.current = onRecordingComplete;

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      if (timerRef.current) clearInterval(timerRef.current);
      const recorder = mediaRecorderRef.current;
      if (recorder) {
        recorder.onstop = null;
        if (recorder.state !== 'inactive') recorder.stop();
        recorder.stream.getTracks().forEach(track => track.stop());
      }
    };
  }, []);

  const startRecording = useCallback(async () => {
    if (startingRef.current || mediaRecorderRef.current?.state === 'recording') return;
    startingRef.current = true;
    let stream: MediaStream | undefined;
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        } 
      });
      
      if (!mountedRef.current) { stream.getTracks().forEach(track => track.stop()); return; }
      const mediaRecorder = createVoiceRecorder(stream);
      
      mediaRecorderRef.current = mediaRecorder;
      chunksRef.current = [];
      startTimeRef.current = Date.now();
      atLimitRef.current = false;
      
      mediaRecorder.ondataavailable = (e) => {
        if (e.data.size > 0) {
          chunksRef.current.push(e.data);
        }
      };
      
      mediaRecorder.onstop = () => {
        const duration = Math.min((Date.now() - startTimeRef.current) / 1000, maxDuration);
        const blob = voiceRecordingBlob(chunksRef.current, mediaRecorder.mimeType);
        
        // Stop all tracks
        mediaRecorder.stream.getTracks().forEach(track => track.stop());
        mediaRecorderRef.current = null;
        
        if (blob.size > 0 && duration > 0.5 && mountedRef.current) {
          const take = { blob, duration: Math.round(duration * 10) / 10 };
          if (atLimitRef.current) setFull(take);
          else completeRef.current(take.blob, take.duration);
        }
        
        // Clear timer
        if (timerRef.current) {
          clearInterval(timerRef.current);
          timerRef.current = null;
        }
        
        setRecordingDuration(0);
        setLiveStream(null);
        setIsRecording(false);
      };

      mediaRecorder.onerror = () => {
        mediaRecorder.onstop = null;
        mediaRecorder.stream.getTracks().forEach(track => track.stop());
        mediaRecorderRef.current = null;
        if (timerRef.current) clearInterval(timerRef.current);
        if (mountedRef.current) {
          setIsRecording(false);
          setLiveStream(null);
          toast.error(_copy("copy.a754a5c36acf", { defaultValue: "Could not access microphone" }));
        }
      };
      
      mediaRecorder.start(100); // Collect data every 100ms
      setLiveStream(stream);
      setIsRecording(true);
      
      // Start duration timer
      timerRef.current = setInterval(() => {
        const elapsed = (Date.now() - startTimeRef.current) / 1000;
        setRecordingDuration(Math.floor(elapsed));
        if (elapsed >= maxDuration && mediaRecorder.state === 'recording') {
          atLimitRef.current = true;
          mediaRecorder.stop();
        }
      }, 100);
      
    } catch (error) {
      stream?.getTracks().forEach(track => track.stop());
      mediaRecorderRef.current = null;
      console.error('Error accessing microphone:', error);
      toast.error(_copy("copy.a754a5c36acf", { defaultValue: "Could not access microphone" }));
    } finally {
      startingRef.current = false;
    }
  }, [maxDuration, _copy]);

  const stopRecording = useCallback(() => {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop();
    }
  }, []);

  const formatDuration = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins}:${secs.toString().padStart(2, '0')}`;
  };

  if (isRecording) {
    return (
      <div data-voice-recording className="flex items-center gap-2 rounded-xl border border-white/[0.08] bg-white/[0.06] pl-2.5 pr-0.5 h-9">
        <div className="flex items-center gap-2 shrink-0">
          <div className="w-2 h-2 rounded-full bg-red-500 animate-pulse" />
          <span className="text-xs text-red-400 tabular-nums">
            {formatDuration(recordingDuration)}
          </span>
        </div>
        <LiveMicBars stream={liveStream} className="w-24 h-[22px]" />
        <Button aria-label={_copy('assistant.stopRecording')}
          type="button"
          variant="ghost"
          size="icon"
          className="h-8 w-8 text-red-400 hover:text-red-300 hover:bg-red-500/20"
          onClick={stopRecording}
        >
          <Square className="w-4 h-4 fill-current" />
        </Button>
      </div>
    );
  }

  if (full) {
    return (
      <div data-voice-ready className="flex items-center gap-1 rounded-xl border border-white/[0.08] bg-white/[0.06] pl-2.5 pr-0.5 h-9">
        <span className="pr-1 text-xs text-white tabular-nums">{formatDuration(Math.floor(full.duration))}</span>
        <Button type="button" variant="ghost" size="icon" className="h-8 w-8 text-zinc-300 hover:text-white" aria-label={_copy('common.cancel', { defaultValue: 'Cancel' })} onClick={() => setFull(null)}>
          <Trash2 className="w-4 h-4" />
        </Button>
        <Button type="button" variant="ghost" size="icon" className="h-8 w-8 text-white" aria-label={_copy('dm.send', { defaultValue: 'Send' })} onClick={() => { setFull(null); completeRef.current(full.blob, full.duration); }}>
          <Send className="w-4 h-4" />
        </Button>
      </div>
    );
  }

  if (hideTrigger) return null;

  return (
    <Button
      type="button"
      variant="ghost"
      size="icon"
      className={triggerClassName ?? "h-8 w-8 text-zinc-400 hover:text-white hover:bg-zinc-700"}
      aria-label={triggerLabel}
      aria-pressed={armed}
      onClick={() => {
        if (!armed) {
          setArmed(true);
          toast.info(_copy('chat.tapAgainRecord', { defaultValue: 'Tap again to record' }), { duration: 1800 });
          return;
        }
        setArmed(false);
        void startRecording();
      }}
      disabled={disabled}
    >
      <Mic className={cn(triggerText ? 'size-4' : 'size-5', armed && 'text-red-400')} />
      {triggerText}
    </Button>
  );
}
