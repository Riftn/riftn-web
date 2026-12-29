import { apiCall } from './core';

export type GpuNetwork = 'vast' | 'runpod' | 'akash';
export type GpuPlace = GpuNetwork | 'epic';
export type MachineKind = 'unreal' | 'open';
export type GpuTask = 'new' | 'build' | 'picture' | 'package' | 'run';

export interface GpuLink { id: GpuPlace; connected: boolean; name?: string; keyHint?: string; dailyLimitUsd?: number; plannedTodayUsd?: number }
export interface GpuOffer { id: string; network: GpuNetwork; gpu: string; vramGb: number; pricePerHour: number; setupUsd: number; place?: string }
export interface GpuMachine {
  id: string; network: GpuNetwork; networkName: string; networkLink: string; kind: MachineKind; unrealVersion?: string; gpu: string;
  state: 'starting' | 'ready' | 'ending' | 'ended' | 'failed'; note?: string; pricePerHour: number; costSoFarUsd: number; startedAt: string; endsAt: string;
}
export interface GpuJob {
  id: string; machineId: string; title: string; state: 'queued' | 'running' | 'done' | 'failed' | 'stopped'; createdAt: string;
  log?: string; files?: { name: string; size: number; url: string }[];
}
export interface FreePicture { state: 'waiting' | 'done' | 'failed'; url?: string; place?: number }

const get = <T>(path: string, params?: Record<string, string>) => apiCall<T>(`/api/gpu/${path}`, { params, requiresAuth: true, timeoutMs: 60_000 });
const send = <T>(path: string, body: Record<string, unknown> = {}, method: 'POST' | 'PATCH' | 'DELETE' = 'POST') =>
  apiCall<T>(`/api/gpu/${path}`, { method, ...(method === 'DELETE' ? {} : { body }), requiresAuth: true, timeoutMs: 90_000 });

export const getGpuLinks = () => get<{ links: GpuLink[] }>('links').then((r) => r.links);
export const connectGpu = (id: GpuPlace, body: { key: string; username?: string }) => send<{ links: GpuLink[] }>(`links/${id}`, body).then((r) => r.links);
export const setGpuLimit = (id: GpuPlace, dailyLimitUsd: number) => send<{ links: GpuLink[] }>(`links/${id}`, { dailyLimitUsd }, 'PATCH').then((r) => r.links);
export const disconnectGpu = (id: GpuPlace) => send<{ links: GpuLink[] }>(`links/${id}`, {}, 'DELETE').then((r) => r.links);
export const getGpuOffers = (kind: MachineKind) => get<{ offers: GpuOffer[]; problems: { network: GpuNetwork; message: string }[] }>('offers', { kind });
export const getGpuMachines = () => get<{ machines: GpuMachine[] }>('machines').then((r) => r.machines);
export const rentGpu = (body: { requestId: string; network: GpuNetwork; offer: string; kind: MachineKind; hours: number; maxPricePerHour: number }) => send<GpuMachine>('machines', body);
export const stopGpu = (id: string) => send<GpuMachine>(`machines/${id}`, {}, 'DELETE');
export const extendGpu = (id: string, hours: number) => send<GpuMachine>(`machines/${id}/extend`, { hours });
export const getGpuJobs = (machineId: string) => get<{ jobs: GpuJob[] }>(`machines/${machineId}/jobs`).then((r) => r.jobs);
export const startGpuJob = (machineId: string, body: { requestId: string; task: GpuTask; project?: string; command?: string }) => send<GpuJob>(`machines/${machineId}/jobs`, body);
export const getGpuJob = (id: string) => get<GpuJob>(`jobs/${id}`);
export const stopGpuJob = (id: string) => send<GpuJob>(`jobs/${id}/stop`);
export const drawFreePicture = (prompt: string) => send<{ id: string }>('pictures', { prompt, shape: 'square' });
export const getFreePicture = (id: string) => get<FreePicture>(`pictures/${id}`);
