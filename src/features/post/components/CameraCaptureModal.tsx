import { useTranslation as _useCopy } from 'react-i18next';
/**
 * Camera Capture Modal
 * ====================
 * Full-screen camera interface for recording video in the post modal.
 * Uses getUserMedia API to work on both desktop and mobile.
 */

import { useState, useRef, useEffect, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { Square, RotateCcw, Loader2 } from "lucide-react";
import Check from "@/components/ui/cut-icons/check";
import Trash2 from "@/components/ui/cut-icons/delete";
import Camera from "@/components/ui/cut-icons/camera";

import Mute from "@/components/ui/cut-icons/mute";
import Volume from "@/components/ui/cut-icons/volume";
import X from "@/components/ui/cut-icons/close";

import { cn } from '@/lib/utils';
import { toast } from 'sonner';

interface CameraCaptureModalProps {
  isOpen: boolean;
  onClose: () => void;
  onVideoRecorded: (videoBlob: Blob) => void;
  onPhotoCaptured?: (imageBlob: Blob) => void;
}

const MAX_DURATION = 180; // 3 minutes max

export function CameraCaptureModal({ isOpen, onClose, onVideoRecorded, onPhotoCaptured }: CameraCaptureModalProps) {
  const { t: _copy } = _useCopy();
  const [isInitializing, setIsInitializing] = useState(true);
  const [isRecording, setIsRecording] = useState(false);
  const [recordingTime, setRecordingTime] = useState(0);
  const [facingMode, setFacingMode] = useState<'user' | 'environment'>('user');
  const [recordedBlob, setRecordedBlob] = useState<Blob | null>(null);
  const [muted, setMuted] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [hasMultipleCameras, setHasMultipleCameras] = useState(false);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);

  const videoRef = useRef<HTMLVideoElement>(null);
  const previewRef = useRef<HTMLVideoElement>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<NodeJS.Timeout | null>(null);

  const generation = useRef(0);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;

  const release = useCallback(() => {
    generation.current++;
    const recorder = mediaRecorderRef.current;
    mediaRecorderRef.current = null;
    if (recorder) {
      recorder.onstop = null;
      recorder.ondataavailable = null;
      if (recorder.state !== 'inactive') recorder.stop();
    }
    streamRef.current?.getTracks().forEach(track => track.stop());
    streamRef.current = null;
    if (timerRef.current) clearInterval(timerRef.current);
  }, []);

  useEffect(() => {
    if (!isOpen) {
      setIsRecording(false);
      setExporting(false);
      setRecordedBlob(null);
      setPreviewUrl(null);
      return;
    }
    if (recordedBlob) return release;
    const id = ++generation.current;
    setIsInitializing(true);
    setHasMultipleCameras(false);
    async function acquire() {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode, width: { ideal: 1920 }, height: { ideal: 1080 } },
          audio: true,
        });
        if (generation.current !== id) {
          stream.getTracks().forEach(track => track.stop());
          return;
        }
        streamRef.current = stream;
        if (videoRef.current) videoRef.current.srcObject = stream;
        setIsInitializing(false);
        const devices = await navigator.mediaDevices.enumerateDevices?.().catch(() => []);
        if (generation.current === id) setHasMultipleCameras((devices ?? []).filter(d => d.kind === 'videoinput').length > 1);
      } catch {
        if (generation.current !== id) return;
        toast.error(_copy("copy.ac7a2d882664", { defaultValue: "Could not access camera. Please check permissions." }));
        closeRef.current();
      }
    }
    void acquire();
    return release;
  }, [isOpen, facingMode, recordedBlob, release, _copy]);

  useEffect(() => () => { if (previewUrl) URL.revokeObjectURL(previewUrl); }, [previewUrl]);

  const flipCamera = () => {
    setFacingMode((prev) => (prev === 'user' ? 'environment' : 'user'));
  };

  const capturePhoto = useCallback(() => {
    if (!videoRef.current || !streamRef.current) return;

    const video = videoRef.current;
    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const ctx = canvas.getContext('2d');
    
    if (!ctx) return;
    
    // Flip horizontally if using front camera
    if (facingMode === 'user') {
      ctx.translate(canvas.width, 0);
      ctx.scale(-1, 1);
    }
    
    ctx.drawImage(video, 0, 0);
    
    const id = generation.current;
    canvas.toBlob((blob) => {
      if (generation.current !== id) return;
      if (blob) {
        if (onPhotoCaptured) {
          onPhotoCaptured(blob);
          handleClose();
        } else {
          // Fallback: download the image
          const url = URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.href = url;
          a.download = `camera-photo-${Date.now()}.png`;
          a.click();
          URL.revokeObjectURL(url);
          toast.success(_copy("copy.8771d9435aca", { defaultValue: "Photo captured!" }));
        }
      }
    }, 'image/png');
  }, [facingMode, onPhotoCaptured, _copy]);

  const startRecording = () => {
    if (!streamRef.current) return;

    chunksRef.current = [];
    const mimeType = MediaRecorder.isTypeSupported('video/webm;codecs=vp9')
      ? 'video/webm;codecs=vp9'
      : MediaRecorder.isTypeSupported('video/webm')
      ? 'video/webm'
      : 'video/mp4';

    const mediaRecorder = new MediaRecorder(streamRef.current, { mimeType });

    mediaRecorder.ondataavailable = (event) => {
      if (event.data.size > 0) {
        chunksRef.current.push(event.data);
      }
    };

    mediaRecorder.onstop = () => {
      const blob = new Blob(chunksRef.current, { type: mimeType });
      setMuted(false);
      setRecordedBlob(blob);
      const url = URL.createObjectURL(blob);
      setPreviewUrl(url);
      
      // Stop camera stream
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((track) => track.stop());
      }
    };

    mediaRecorderRef.current = mediaRecorder;
    mediaRecorder.start(1000);
    setIsRecording(true);
    setRecordingTime(0);

    // Start timer
    timerRef.current = setInterval(() => {
      setRecordingTime((prev) => {
        if (prev >= MAX_DURATION - 1) {
          stopRecording();
          return MAX_DURATION;
        }
        return prev + 1;
      });
    }, 1000);
  };

  const stopRecording = () => {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop();
    }
    if (timerRef.current) {
      clearInterval(timerRef.current);
    }
    setIsRecording(false);
  };

  const retake = () => {
    if (previewUrl) {
      URL.revokeObjectURL(previewUrl);
    }
    setPreviewUrl(null);
    setRecordedBlob(null);
    setRecordingTime(0);
  };

  const confirmVideo = async () => {
    if (!recordedBlob || exporting) return;
    let video = recordedBlob;
    if (muted) {
      const id = generation.current;
      setExporting(true);
      try {
        const { silentCameraVideo } = await import('../lib/camera-audio');
        video = await silentCameraVideo(recordedBlob);
      } catch {
        if (generation.current === id) {
          toast.error(_copy('videoPlayer.processingFailed'));
        }
        return;
      } finally {
        if (generation.current === id) setExporting(false);
      }
      if (generation.current !== id) return;
    }
    onVideoRecorded(video);
    handleClose();
  };

  const handleClose = () => {
    release();
    setPreviewUrl(null);
    setRecordedBlob(null);
    setRecordingTime(0);
    setIsRecording(false);
    onClose();
  };

  // Format time as MM:SS
  const formatTime = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins}:${secs.toString().padStart(2, '0')}`;
  };

  if (!isOpen) return null;

  // The composer drawer stays mounted underneath this, and Radix pins
  // `pointer-events: none` on the body while a dialog is open — a portalled
  // child of the body inherits that lock, so the camera UI would paint and
  // take no clicks. `pointer-events-auto` opts this subtree back in.
  const modalContent = (
    <div data-overlay-content className="pointer-events-auto fixed inset-0 z-[9999] bg-black flex flex-col">
      {/* Header */}
      <div className="absolute top-0 left-0 right-0 z-10 flex items-center justify-between p-4 bg-gradient-to-b from-black/60 to-transparent">
        <button
          onClick={handleClose}
          className="w-10 h-10 rounded-xl bg-black/40 backdrop-blur-sm flex items-center justify-center"
        >
          <X className="w-5 h-5 text-white" />
        </button>
        
        {/* Timer */}
        <div className="flex items-center gap-2">
          {isRecording && (
            <div className="w-3 h-3 bg-red-500 rounded-full animate-pulse" />
          )}
          <span className="text-white font-mono text-lg">
            {formatTime(recordingTime)} / {formatTime(MAX_DURATION)}
          </span>
        </div>

        {/* Flip camera button */}
        {hasMultipleCameras && !recordedBlob && (
          <button
            onClick={flipCamera}
            disabled={isRecording}
            className="w-10 h-10 rounded-xl bg-black/40 backdrop-blur-sm flex items-center justify-center disabled:opacity-50"
          >
            <RotateCcw className="w-5 h-5 text-white" />
          </button>
        )}
        {recordedBlob ? (
          <button
            type="button"
            disabled={exporting}
            aria-pressed={muted}
            onClick={() => {
              const preview = previewRef.current;
              if (preview && muted && preview.volume === 0) preview.volume = 1;
              setMuted(!muted);
            }}
            className="flex items-center gap-2 rounded-xl bg-black/60 px-3 h-10 text-white"
          >
            {muted ? <Mute className="w-5 h-5" /> : <Volume className="w-5 h-5" />}
            {_copy(muted ? 'common.unmute' : 'common.mute')}
          </button>
        ) : !hasMultipleCameras && <div className="w-10" />}
      </div>

      {/* Progress bar */}
      {isRecording && (
        <div className="absolute top-0 left-0 right-0 h-1 bg-white/20 z-20">
          <div
            className="h-full bg-red-500 transition-all duration-1000 ease-linear"
            style={{ width: `${(recordingTime / MAX_DURATION) * 100}%` }}
          />
        </div>
      )}

      {/* Video preview */}
      <div className="flex-1 relative">
        {isInitializing && (
          <div className="absolute inset-0 flex items-center justify-center bg-black">
            <Loader2 className="w-8 h-8 text-white animate-spin" />
          </div>
        )}
        
        {!recordedBlob ? (
          <video
            ref={videoRef}
            autoPlay
            playsInline
            {...{"webkit-playsinline": ""}}
            muted
            className={cn(
              'w-full h-full object-cover',
              facingMode === 'user' && 'scale-x-[-1]'
            )}
          />
        ) : previewUrl ? (
          <video
            ref={previewRef}
            src={previewUrl}
            controls={!exporting}
            muted={muted}
            onVolumeChange={({ currentTarget }) => setMuted(currentTarget.muted || currentTarget.volume === 0)}
            playsInline
            {...{"webkit-playsinline": ""}}
            className="w-full h-full object-cover"
          />
        ) : null}
      </div>

      {/* Controls */}
      <div className="absolute bottom-0 left-0 right-0 p-8 bg-gradient-to-t from-black/60 to-transparent">
        <div className="flex items-center justify-center gap-6">
          {!recordedBlob ? (
            <div className="flex items-center gap-4">
              {/* Capture photo button */}
              <button
                onClick={capturePhoto}
                disabled={isInitializing || isRecording}
                className={cn(
                  'w-16 h-16 rounded-xl flex items-center justify-center transition-all',
                  'bg-white/10 backdrop-blur-[24px] backdrop-saturate-[180%] border border-white/20',
                  'hover:bg-white/20 disabled:opacity-50'
                )}
              >
                <Camera className="w-6 h-6 text-white" />
              </button>
              
              {/* Record video button */}
              <button
                onClick={isRecording ? stopRecording : startRecording}
                disabled={isInitializing}
                className={cn(
                  'w-16 h-16 rounded-xl flex items-center justify-center transition-all',
                  'bg-white/10 backdrop-blur-[24px] backdrop-saturate-[180%] border border-white/20',
                  'hover:bg-white/20 disabled:opacity-50',
                  isRecording && 'bg-red-500/20 border-red-500/40'
                )}
              >
                {isRecording ? (
                  <Square className="w-6 h-6 text-white fill-white" />
                ) : (
                  <div className="w-8 h-8 rounded-full bg-red-500" />
                )}
              </button>
            </div>
          ) : (
            <div className="flex items-center gap-4 w-full">
              <button
                disabled={exporting}
                onClick={retake}
                className="flex-1 h-14 rounded-xl bg-red-500/20 backdrop-blur-[24px] backdrop-saturate-[180%] border border-red-500/40 flex items-center justify-center gap-2 hover:bg-red-500/30 transition-all"
              >
                <Trash2 className="w-5 h-5 text-red-400" />
                <span className="text-red-400 font-medium">{_copy("copy.e2d0a54968ea", { defaultValue: "Delete" })}</span>
              </button>
              <button
                disabled={exporting}
                onClick={confirmVideo}
                className="flex-1 h-14 rounded-xl bg-white/10 backdrop-blur-[24px] backdrop-saturate-[180%] border border-white/20 flex items-center justify-center gap-2 hover:bg-white/20 transition-all"
              >
                {exporting ? <Loader2 className="w-5 h-5 text-white animate-spin" /> : <Check className="w-5 h-5 text-white" />}
                <span className="text-white font-medium">{_copy("copy.30be3ea2fb19", { defaultValue: "Use Video" })}</span>
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );

  return createPortal(modalContent, document.body);
}
