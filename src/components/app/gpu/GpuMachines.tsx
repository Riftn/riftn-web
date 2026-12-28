import { useEffect, useState, type ReactNode } from 'react';
import { ChevronDown, Download } from 'lucide-react';
import { toast } from 'sonner';
import { KitButton } from '@/components/app/page-kit/PageKit';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { isLive, useGpuAction, useGpuJob, useGpuJobs, useGpuText } from '@/hooks/use-gpu';
import { extendGpu, startGpuJob, stopGpu, stopGpuJob, type GpuJob, type GpuMachine, type GpuTask } from '@/lib/api/dehub/gpu';
import { askConfirm } from '@/lib/ask';
import { cn } from '@/lib/utils';
import { FIELD } from './GpuAccounts';

const JOB_STATE = { queued: 'jobQueued', running: 'jobRunning', done: 'jobDone', failed: 'jobFailed', stopped: 'jobStopped' } as const;
const refused = (err: Error) => { toast.error(err.message); };

export function GpuMachines({ machines }: { machines: GpuMachine[] }) {
  // What is on, and the last one that is off so its files can still be fetched.
  const shown = [...machines.filter(isLive), ...machines.filter((m) => !isLive(m)).slice(0, 1)];
  return <ul className="divide-y divide-white/10">{shown.map((m) => <li key={m.id} className="py-5 first:pt-0 last:pb-0"><Machine machine={m} /></li>)}</ul>;
}

function Machine({ machine: m }: { machine: GpuMachine }) {
  const tx = useGpuText();
  const stop = useGpuAction(stopGpu), extend = useGpuAction((id: string) => extendGpu(id, 1));
  const { data: jobs } = useGpuJobs(m);
  const on = m.state === 'starting' || m.state === 'ready';
  return (
    <article className="space-y-4">
      {on ? (
        <div className="flex items-center gap-4">
          <TimeLeft machine={m} />
          <div className="min-w-0 flex-1">
            <h3 className="truncate text-[18px] font-bold leading-tight text-white">{m.gpu.replace(/_/g, ' ')}</h3>
            <p className="mt-0.5 truncate text-[13px] opacity-80">{[m.unrealVersion && `Unreal ${m.unrealVersion}`, tx(m.state), m.networkName].filter(Boolean).join(' · ')}</p>
            <dl className="mt-3 flex flex-wrap gap-x-6 gap-y-2">
              <Figure label={tx('spentSoFar')}>${m.costSoFarUsd.toFixed(2)}</Figure>
              <Figure label={tx('anHour')}>${m.pricePerHour.toFixed(2)}</Figure>
            </dl>
          </div>
        </div>
      ) : (
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h3 className="truncate text-[15px] font-semibold text-white">{m.gpu.replace(/_/g, ' ')}{m.unrealVersion ? ` · Unreal ${m.unrealVersion}` : ''}</h3>
            <p className="truncate text-[13px] opacity-80">{[tx('soFar', { cost: m.costSoFarUsd.toFixed(2) }), m.networkName].join(' · ')}</p>
          </div>
          <span className="shrink-0 text-[13px] font-semibold text-white">{tx(m.state)}</span>
        </div>
      )}
      {m.note && <p className="text-[13px] leading-snug opacity-80 [overflow-wrap:anywhere]">{m.note}</p>}
      {m.state === 'starting' && m.kind === 'unreal' && <p className="text-[13px] leading-snug opacity-80">{tx('loadingUnreal')}</p>}
      {on && <Work machine={m} />}
      {!!jobs?.length && <ul className="divide-y divide-white/10">{jobs.slice(0, 6).map((job) => <li key={job.id}><Job job={job} /></li>)}</ul>}
      {on && (
        <div className="flex flex-wrap gap-2">
          <KitButton variant="quiet" disabled={extend.isPending} onClick={async () => {
            if (await askConfirm(tx('addAsk', { price: m.pricePerHour.toFixed(2) }), { action: tx('addHour') })) extend.mutate(m.id, { onError: refused });
          }}>{tx('addHour')}</KitButton>
          <KitButton variant="quiet" disabled={stop.isPending} onClick={async () => {
            if (await askConfirm(tx('stopAsk'), { action: tx('stop'), body: tx('stopBody'), danger: true })) stop.mutate(m.id, { onError: refused });
          }}>{tx('stop')}</KitButton>
        </div>
      )}
    </article>
  );
}

const Figure = ({ label, children }: { label: string; children: ReactNode }) => (
  <div className="flex flex-col-reverse">
    <dt className="text-[12px] opacity-80">{label}</dt>
    <dd className="text-[16px] font-bold leading-tight tabular-nums text-white">{children}</dd>
  </div>
);

const ROUND = 2 * Math.PI * 42;

/** The rented time as a ring that empties. */
function TimeLeft({ machine: m }: { machine: GpuMachine }) {
  const tx = useGpuText();
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 15_000);
    return () => window.clearInterval(timer);
  }, []);
  const end = new Date(m.endsAt).getTime(), whole = end - new Date(m.startedAt).getTime();
  const left = Math.max(0, end - now), minutes = Math.ceil(left / 60_000);
  const part = whole > 0 ? Math.min(1, left / whole) : 0;
  return (
    <div role="timer" className="relative h-24 w-24 shrink-0 text-white">
      <svg viewBox="0 0 96 96" className="h-full w-full -rotate-90" aria-hidden>
        <circle cx="48" cy="48" r="42" fill="none" stroke="currentColor" strokeWidth="7" opacity=".16" />
        {part > 0 && <circle cx="48" cy="48" r="42" fill="none" stroke="currentColor" strokeWidth="7" strokeLinecap="round" strokeDasharray={`${part * ROUND} ${ROUND}`} />}
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className="text-[19px] font-bold leading-none tabular-nums">{Math.floor(minutes / 60)}:{String(minutes % 60).padStart(2, '0')}</span>
        <span className="mt-1 text-[12px] leading-none opacity-80">{tx('left')}</span>
      </div>
    </div>
  );
}

function Work({ machine }: { machine: GpuMachine }) {
  const tx = useGpuText();
  const unreal = machine.kind === 'unreal', id = `gpu-work-${machine.id}`;
  const [typed, setTyped] = useState('');
  const start = useGpuAction((task: GpuTask) => startGpuJob(machine.id, { requestId: crypto.randomUUID(), task, ...(unreal ? { project: typed } : { command: typed }) }));
  const ready = unreal ? /^[A-Za-z][A-Za-z0-9]{1,19}$/.test(typed) : !!typed.trim();
  const go = (task: GpuTask) => start.mutate(task, { onSuccess: () => { if (!unreal) setTyped(''); }, onError: refused });
  const tasks: [GpuTask, string][] = unreal ? [['new', tx('taskNew')], ['build', tx('taskBuild')], ['picture', tx('taskPicture')], ['package', tx('taskPackage')]] : [['run', tx('run')]];
  return (
    <form onSubmit={(e) => { e.preventDefault(); if (!unreal && ready && !start.isPending) go('run'); }}>
      <Label htmlFor={id} className="mb-1.5 block text-xs text-zinc-300">{tx(unreal ? 'project' : 'command')}</Label>
      <Input
        id={id} value={typed} maxLength={unreal ? 20 : 2000} placeholder={unreal ? 'SkyRunner' : 'nvidia-smi'} autoComplete="off" autoCapitalize="none" spellCheck={false}
        onChange={(e) => setTyped(unreal ? e.target.value.replace(/[^A-Za-z0-9]/g, '') : e.target.value)} className={cn(FIELD, !unreal && 'font-mono')}
      />
      <div className="mt-3 flex flex-wrap gap-2">
        {tasks.map(([task, label]) => (
          <Button key={task} type="button" variant="secondary" disabled={!ready || start.isPending} loading={start.isPending && start.variables === task} onClick={() => go(task)}>{label}</Button>
        ))}
      </div>
    </form>
  );
}

function Job({ job }: { job: GpuJob }) {
  const tx = useGpuText();
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className="flex min-h-12 w-full items-center gap-3 text-start">
        <span className="min-w-0 flex-1 truncate text-[14px] font-medium text-white">{job.title}</span>
        <span className="shrink-0 text-[13px] opacity-80">{tx(JOB_STATE[job.state])}</span>
        <ChevronDown className={cn('h-4 w-4 shrink-0 opacity-60 transition-transform duration-200', open && 'rotate-180')} aria-hidden />
      </button>
      {open && <Result id={job.id} />}
    </>
  );
}

const size = (bytes: number) => (bytes >= 1e9 ? `${(bytes / 1e9).toFixed(1)} GB` : bytes >= 1e6 ? `${Math.round(bytes / 1e6)} MB` : `${Math.max(1, Math.round(bytes / 1e3))} KB`);

function Result({ id }: { id: string }) {
  const tx = useGpuText();
  const { data: job } = useGpuJob(id);
  const stop = useGpuAction(stopGpuJob);
  if (!job) return <div data-page-loading aria-hidden className="theme-skeleton mb-3 h-24 rounded-lg" />;
  return (
    <div className="space-y-3 pb-4">
      <pre dir="ltr" className="max-h-56 overflow-auto whitespace-pre-wrap text-start font-mono text-[12px] leading-relaxed text-white opacity-90 [overflow-wrap:anywhere]">{job.log?.slice(-6000) || tx('noLog')}</pre>
      {!!job.files?.length && (
        <>
          <ul className="space-y-1">
            {job.files.map((f) => (
              <li key={f.url}>
                <a href={f.url} download={f.name} className="flex min-h-11 items-center gap-2 text-[14px] font-semibold text-white">
                  <Download className="h-4 w-4 shrink-0" aria-hidden /><span className="min-w-0 truncate underline underline-offset-4">{f.name}</span><span className="shrink-0 text-[13px] font-normal opacity-80">{size(f.size)}</span>
                </a>
              </li>
            ))}
          </ul>
          <p className="text-[13px] opacity-80">{tx('filesKept')}</p>
        </>
      )}
      {(job.state === 'queued' || job.state === 'running') && <KitButton variant="quiet" disabled={stop.isPending} onClick={() => stop.mutate(id, { onError: refused })}>{tx('stopJob')}</KitButton>}
    </div>
  );
}
