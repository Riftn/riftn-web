import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import { useAuth } from '@/contexts/AuthContext';
import { getFreePicture, getGpuJob, getGpuJobs, getGpuLinks, getGpuMachines, getGpuOffers, type GpuJob, type GpuLink, type GpuMachine, type MachineKind } from '@/lib/api/dehub/gpu';
import { GPU_COPY, type GpuCopyKey } from '@/lib/gpu-copy';

export function useGpuText() {
  const { t } = useTranslation();
  return useCallback((key: GpuCopyKey, values?: Record<string, unknown>) => t(`gpuPage.${key}`, { defaultValue: GPU_COPY[key], ...values }), [t]);
}

export const isLive = (m: GpuMachine) => ['starting', 'ready', 'ending'].includes(m.state);
const working = (job?: GpuJob) => job?.state === 'queued' || job?.state === 'running';

export function useGpuLinks() {
  const { walletAddress } = useAuth();
  return useQuery({ queryKey: ['gpu', walletAddress, 'links'], queryFn: getGpuLinks, enabled: !!walletAddress, retry: 1 });
}
export function useGpuMachines() {
  const { walletAddress } = useAuth();
  return useQuery({
    queryKey: ['gpu', walletAddress, 'machines'], queryFn: getGpuMachines, enabled: !!walletAddress, retry: 1,
    refetchInterval: (q) => (q.state.data?.some(isLive) ? 15_000 : false),
  });
}
/** Live prices. A minute old is old: the machine may be gone. */
export function useGpuOffers(kind: MachineKind, enabled: boolean) {
  const { walletAddress } = useAuth();
  return useQuery({ queryKey: ['gpu', walletAddress, 'offers', kind], queryFn: () => getGpuOffers(kind), enabled: enabled && !!walletAddress, retry: false, staleTime: 60_000 });
}
export function useGpuJobs(machine: GpuMachine) {
  const { walletAddress } = useAuth();
  return useQuery({
    queryKey: ['gpu', walletAddress, 'jobs', machine.id], queryFn: () => getGpuJobs(machine.id), retry: 1,
    refetchInterval: (q) => (isLive(machine) && q.state.data?.some(working) ? 8_000 : false),
  });
}
export function useGpuJob(id: string) {
  const { walletAddress } = useAuth();
  return useQuery({ queryKey: ['gpu', walletAddress, 'job', id], queryFn: () => getGpuJob(id), retry: 1, refetchInterval: (q) => (working(q.state.data) ? 5_000 : false) });
}
export function useFreePicture(id: string | null) {
  return useQuery({ queryKey: ['gpu-picture', id], queryFn: () => getFreePicture(id!), enabled: !!id, retry: 2, refetchInterval: (q) => (q.state.data && q.state.data.state !== 'waiting' ? false : 10_000) });
}
/** A change that shows up in the lists, with the server's own words when it is refused. */
export function useGpuAction<A, T>(work: (input: A) => Promise<T>) {
  const { walletAddress } = useAuth();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: work,
    onSettled: () => Promise.all(['machines', 'jobs', 'job', 'links'].map((what) => qc.invalidateQueries({ queryKey: ['gpu', walletAddress, what] }))),
  });
}
export function useSetLinks() {
  const { walletAddress } = useAuth();
  const qc = useQueryClient();
  return (links: GpuLink[]) => {
    qc.setQueryData(['gpu', walletAddress, 'links'], links);
    void qc.invalidateQueries({ queryKey: ['gpu', walletAddress, 'offers'] });
  };
}
