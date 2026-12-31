import { lazy, Suspense, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Loader2, Palette } from 'lucide-react';
import { toast } from 'sonner';
import { useAuth } from '@/contexts/AuthContext';
import { useFreeImages } from '@/hooks/use-ai-quote';
import { IMAGE_MODELS, type ImageModelKey } from '@/constants/image-models.constants';

const ImagePaywallModal = lazy(() => import('@/components/app/image/ImagePaywallModal').then((m) => ({ default: m.ImagePaywallModal })));
const FIRST_MODEL: ImageModelKey = 'gemini-2.5-flash' in IMAGE_MODELS ? 'gemini-2.5-flash' : Object.keys(IMAGE_MODELS)[0];

/** The scene the cover shows, from the title and how the story opens. */
export const coverPrompt = (title: string, body: string) =>
  `Wide cover picture for a story, one clear scene, no words or letters in the picture. "${title.trim()}". ${body.replace(/[#*_>`[\]()]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 600)}`;

/** Draws a cover from the article's own words: a free picture first, else the usual price. */
export function MakeCover({ title, body, onCover, className }: { title: string; body: string; onCover: (file: File) => void; className?: string }) {
  const { t } = useTranslation();
  const { walletAddress, openLoginModal } = useAuth();
  const [drawing, setDrawing] = useState(false);
  const [payOpen, setPayOpen] = useState(false);
  const [model, setModel] = useState<ImageModelKey>(FIRST_MODEL);
  const free = useFreeImages(walletAddress || null);
  const freeModel = free.remaining > 0 ? free.models.find((m) => m in IMAGE_MODELS) : undefined;

  const draw = async (pay: { txHash?: string; model: string }) => {
    setPayOpen(false);
    setDrawing(true);
    try {
      const { generateImage } = await import('@/lib/creator/generationEngine');
      const url = await generateImage({ prompt: coverPrompt(title, body), model: pay.model, aspectRatio: '16:9', ...(pay.txHash ? { txHash: pay.txHash } : { useFree: true }) });
      const read = async (from: string) => (await fetch(from)).blob();
      const blob = await read(url).catch(async () => read((await import('@/lib/outside-image')).outsideImage(url)));
      const type = blob.type.startsWith('image/') ? blob.type : 'image/png';
      onCover(new File([blob], `cover.${type.split('/')[1] || 'png'}`, { type }));
      if (!pay.txHash) void free.refetch();
    } catch (err) {
      toast.error((err as Error)?.message || t('nftCreate.pictureFailed', { defaultValue: 'Could not make the picture. Try again.' }));
    } finally {
      setDrawing(false);
    }
  };

  return (
    <>
      <button type="button" className={className} disabled={drawing} onClick={() => {
        if (!walletAddress) openLoginModal();
        else if (freeModel) void draw({ model: freeModel });
        else setPayOpen(true);
      }}>
        {drawing ? <Loader2 className="animate-spin" /> : <Palette />}
        {t('shortStory.cover', { defaultValue: 'Make a cover' })}
      </button>
      {payOpen && (
        <Suspense fallback={null}>
          <ImagePaywallModal open={payOpen} onOpenChange={setPayOpen} model={IMAGE_MODELS[model]} selectedModelKey={model}
            onModelChange={setModel} onConfirm={(txHash) => void draw({ txHash, model })} isGenerating={drawing} />
        </Suspense>
      )}
    </>
  );
}
