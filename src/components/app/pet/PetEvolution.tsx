import { useEffect, useMemo, useRef, useState } from 'react';
import { PET_STAGES, type PetStage, type StreamPet } from '@/lib/api/dehub/stream-pet';

import { evolutionScene } from './evolution-scene';

interface Props {
  pet: StreamPet;
  stage: PetStage;
  live?: boolean;
  onVisible?: (visible: boolean) => void;
  onEnd?: () => void;
}

export function PetEvolution({ pet, stage, live, onEnd, onVisible }: Props) {
  const frame = useRef<HTMLIFrameElement>(null);
  const [ready, setReady] = useState(false);
  useEffect(() => { onVisible?.(ready); }, [ready, onVisible]);
  const html = useMemo(() => evolutionScene(pet.look, pet.color, PET_STAGES.indexOf(stage), live),
    [pet.look, pet.color, stage, live]);
  useEffect(() => {
    function receive(event: MessageEvent) {
      if (event.origin !== 'null' || event.source !== frame.current?.contentWindow) return;
      if (event.data === 'pet-evolution:ready') setReady(true);
      if (event.data === 'pet-evolution:failed' || event.data === 'pet-evolution:done') {
        setReady(false);
        onEnd?.();
      }
    }
    window.addEventListener('message', receive);
    return () => window.removeEventListener('message', receive);
  }, [onEnd]);
  return (
    <iframe ref={frame} title={pet.name} aria-hidden tabIndex={-1} referrerPolicy="no-referrer"
      sandbox="allow-scripts" srcDoc={html}
      className="pointer-events-none absolute inset-0 h-full w-full border-0"
      style={{ opacity: ready ? 1 : 0 }} />
  );
}
