/**
 * Quick controls: the switches a creator reaches for mid-stream. Each one
 * holds for everyone at once — every viewer's app and the OBS page — and
 * stays as set until it is flipped back.
 */
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Switch } from '@/components/ui/switch';
import { PageSection } from '@/components/app/page-kit/PageKit';
import { getMyOverlay, setMyControls } from '@/lib/api/dehub/live-overlay';
import { parseControls, type CreatorOverlay, type OverlayControls } from '@/lib/live-overlay/types';

const MY_OVERLAY_KEY = ['my-overlay'] as const;

const SWITCHES: Array<keyof OverlayControls> = ['alertsPaused', 'soundsMuted', 'readAloudMuted', 'recordingOff'];

/** Flips one switch at once, and back if the server says no. */
function useFlipControl(queryKey: readonly unknown[], controls: OverlayControls) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (change: Partial<OverlayControls>) => setMyControls(change),
    onMutate: (change) => {
      const previous = queryClient.getQueryData<CreatorOverlay>(queryKey);
      queryClient.setQueryData<CreatorOverlay>(queryKey, (prev) => (prev ? { ...prev, controls: { ...controls, ...change } } : prev));
      return { previous };
    },
    onSuccess: (saved) => queryClient.setQueryData<CreatorOverlay>(queryKey, (prev) => (prev ? { ...prev, controls: saved.controls, version: saved.version } : saved)),
    onError: (_err, _change, context) => {
      if (context?.previous) queryClient.setQueryData(queryKey, context.previous);
      toast.error(t('liveStudio.controls.failed'));
    },
  });
}

/** The recording switch on its own, for the Go live sheet. Off limits until the saved choice is known. */
export function RecordingOffSwitch({ icon }: { icon?: ReactNode }) {
  const { t } = useTranslation();
  const { data } = useQuery({ queryKey: MY_OVERLAY_KEY, queryFn: getMyOverlay, staleTime: 30_000 });
  const controls = parseControls(data?.controls);
  const flip = useFlipControl(MY_OVERLAY_KEY, controls);
  return (
    <label className="flex cursor-pointer items-center justify-between gap-3 py-0.5">
      <span className="flex min-w-0 items-center gap-2 text-sm text-white">{icon}{t('liveStudio.controls.recordingOff')}</span>
      <Switch
        checked={!!controls.recordingOff}
        disabled={!data || flip.isPending}
        onCheckedChange={(on) => flip.mutate({ recordingOff: on })}
        className="shrink-0 data-[state=checked]:bg-white"
      />
    </label>
  );
}

export function QuickControls({ overlay, queryKey }: { overlay: CreatorOverlay; queryKey: readonly unknown[] }) {
  const { t } = useTranslation();
  const controls = parseControls(overlay.controls);
  const flip = useFlipControl(queryKey, controls);

  return (
    <PageSection title={t('liveStudio.controls.title')}>
      <ul className="space-y-3">
        {SWITCHES.map((key) => (
          <li key={key}>
            <label className="flex cursor-pointer items-center justify-between gap-4">
              <span className="min-w-0 text-sm font-medium text-white">{t(`liveStudio.controls.${key}`)}</span>
              <Switch
                checked={!!controls[key]}
                disabled={flip.isPending}
                onCheckedChange={(on) => flip.mutate({ [key]: on })}
                aria-label={t(`liveStudio.controls.${key}`)}
              />
            </label>
          </li>
        ))}
      </ul>
    </PageSection>
  );
}
