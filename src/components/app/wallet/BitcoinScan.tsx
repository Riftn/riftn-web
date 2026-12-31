import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Input } from '@/components/ui/input';
import { readPayTarget, type BitcoinNetwork } from '@/lib/bitcoin/request';

/** Camera on a Lightning code. Pasting works too, for when there is no camera. */
export function BitcoinScan({ network, onFound }: { network: BitcoinNetwork; onFound: (value: string) => void }) {
  const { t } = useTranslation();
  const video = useRef<HTMLVideoElement>(null);
  const found = useRef(onFound);
  found.current = onFound;
  const [problem, setProblem] = useState<'camera' | 'code' | null>(null);

  useEffect(() => {
    let stopped = false;
    let stream: MediaStream | undefined;
    let timer: ReturnType<typeof setTimeout>;
    const canvas = document.createElement('canvas');
    const pen = canvas.getContext('2d', { willReadFrequently: true });
    void (async () => {
      try {
        const [{ default: jsQR }, camera] = await Promise.all([
          import('jsqr'),
          navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' }, audio: false }),
        ]);
        stream = camera;
        const view = video.current;
        if (stopped || !view || !pen) { camera.getTracks().forEach(track => track.stop()); return; }
        view.srcObject = camera;
        await view.play();
        const look = () => {
          if (stopped) return;
          const scale = Math.min(1, 640 / Math.max(view.videoWidth, view.videoHeight, 1));
          canvas.width = Math.round(view.videoWidth * scale);
          canvas.height = Math.round(view.videoHeight * scale);
          if (canvas.width && canvas.height) {
            pen.drawImage(view, 0, 0, canvas.width, canvas.height);
            const code = jsQR(pen.getImageData(0, 0, canvas.width, canvas.height).data, canvas.width, canvas.height);
            if (code?.data) {
              if (readPayTarget(code.data, network)) { found.current(code.data); return; }
              setProblem('code');
            }
          }
          timer = setTimeout(look, 150);
        };
        look();
      } catch {
        if (!stopped) setProblem('camera');
      }
    })();
    return () => {
      stopped = true;
      clearTimeout(timer);
      stream?.getTracks().forEach(track => track.stop());
    };
  }, [network]);

  return (
    <div className="space-y-4">
      {problem !== 'camera' && (
        <div data-on-media className="aspect-square overflow-hidden rounded-2xl bg-black">
          <video ref={video} muted playsInline className="h-full w-full object-cover" />
        </div>
      )}
      {problem && (
        <p role="alert" className="text-sm text-zinc-300">
          {problem === 'camera' ? t('bitcoin.noCamera', 'Allow the camera to scan, or paste the code.') : t('bitcoin.cantRead', 'This isn’t a Lightning invoice or address.')}
        </p>
      )}
      <Input
        aria-label={t('bitcoin.sendTo', 'Lightning invoice or address')}
        placeholder={t('bitcoin.sendTo', 'Lightning invoice or address')}
        onChange={event => { if (readPayTarget(event.target.value, network)) onFound(event.target.value); }}
        autoComplete="off" autoCapitalize="off" autoCorrect="off" spellCheck={false}
        className="border-white/10 bg-white/5 text-white"
      />
    </div>
  );
}
