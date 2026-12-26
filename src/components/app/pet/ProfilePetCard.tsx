/**
 * A creator's stream pet on their profile. Renders nothing for someone without
 * a pet, or who chose to keep it off their profile. The owner can tuck it away
 * from the card itself; Settings > Privacy brings it back (Requests c131a094).
 */
import { useRef } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { saveMyPet } from '@/lib/api/dehub/stream-pet';
import { useLateArrival } from '@/hooks/use-late-arrival';
import { PetCard } from './PetCard';
import { creatorPetKey, useCreatorPet } from './profile-pet';

export default function ProfilePetCard({ address, own, className }: { address?: string | null; own?: boolean; className?: string }) {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const { data } = useCreatorPet(address);
  const hide = useMutation({
    mutationFn: () => saveMyPet({ showOnProfile: false }),
    onSuccess: () => {
      qc.setQueryData(creatorPetKey(address), null);
      void qc.invalidateQueries({ queryKey: ['my-stream-pet'] });
      toast.success(t('profileCards.hidden'));
    },
    onError: () => toast.error(t('streamPet.errors.failed')),
  });
  const cardRef = useRef<HTMLDivElement>(null);
  useLateArrival(cardRef, !!data);
  if (!data) return null;
  return (
    <div ref={cardRef} className={className}>
      <PetCard pet={data} own={own} onHide={own ? () => hide.mutate() : undefined} />
    </div>
  );
}
