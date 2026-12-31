import { z } from 'zod/v3';
import { ORIGIN, SCOPE, api, inArea, query, recordId, requestId, stop, success, tool } from './account-mcp-kit.js';
import { only } from './account-mcp-shape.js';

/**
 * GPU machines the person rents with their own account at a GPU network, and the Unreal Engine work done on them.
 * Keys are only ever typed in on riftn.com/gpu. Nothing here takes one or shows one.
 */

const PAGE = `${ORIGIN}/gpu`, LOG_SHOWN = 8000;
const dollars = value => `$${Number(value).toFixed(2)}`;
const machine = m => only({
  machine_id: m.id, state: m.state, note: m.note, kind: m.kind, unreal_version: m.unrealVersion, gpu: m.gpu, vram_mb: m.vramMb, network: m.networkName,
  usd_per_hour: m.pricePerHour, usd_so_far: m.costSoFarUsd, ends_at: m.endsAt, ended_at: m.endedAt, stops_after_idle_minutes: m.idleMinutes || undefined,
});
const job = j => only({
  job_id: j.id, machine_id: j.machineId, title: j.title, state: j.state, exit_code: j.exitCode, started_at: j.startedAt, ended_at: j.endedAt,
  // The end of a log says what went wrong.
  log: j.log?.slice(-LOG_SHOWN), files: j.files?.map(f => ({ name: f.name, bytes: f.size, url: f.url })), files_open_for: j.files?.length ? 'The links work for an hour. The files are kept for 7 days.' : undefined,
});
const need = (a, ...names) => { for (const name of names) if (a[name] === undefined) throw stop(`Give \`${name}\`.`); };

inArea('gpu');
tool('riftn_gpu', 'See GPUs, machines and Unreal jobs', 'Read everything about renting a GPU: `networks` the person connected and their daily limit, `offers` with live prices, `unreal_versions` they can use, their `machines`, the `jobs` on one machine, one `job` with its log and files, or a free `picture`. Networks and Unreal access are connected by the person on riftn.com/gpu, never in a chat. A job can take from a minute to hours: check again after a few minutes, not every few seconds.', {
  show: z.enum(['networks', 'offers', 'unreal_versions', 'machines', 'jobs', 'job', 'picture']),
  kind: z.enum(['unreal', 'open']).default('unreal').describe('For offers. unreal comes with Unreal Engine. open is a plain Linux machine with a GPU, for Godot, Blender and other tools, and needs no Unreal access.'),
  max_usd_per_hour: z.number().min(0.05).max(20).default(1), machine_id: recordId.optional(), job_id: recordId.optional(), picture_id: z.string().uuid().optional(),
}, SCOPE.gpu, async (a, ctx) => {
  switch (a.show) {
    case 'networks': {
      const { links } = await api(ctx, '/gpu/links');
      return success({ networks: links.map(l => only({ network: l.id, connected: l.connected, usd_limit_per_day: l.dailyLimitUsd, usd_planned_today: l.plannedTodayUsd })), connect_url: PAGE });
    }
    case 'offers': {
      const { offers, problems } = await api(ctx, `/gpu/offers?${query({ kind: a.kind, maxPrice: a.max_usd_per_hour })}`);
      return success({ offers: offers.map(o => only({ offer_id: o.id, network: o.network, gpu: o.gpu, vram_gb: o.vramGb, usd_per_hour: o.pricePerHour, usd_once: o.setupUsd || undefined, place: o.place })), problems, paid_by: 'The person\'s own account at that network, in dollars. Not Tokens.' });
    }
    case 'unreal_versions': return success(await api(ctx, '/gpu/unreal-versions'));
    case 'machines': return success({ machines: (await api(ctx, '/gpu/machines')).machines.map(machine) });
    case 'jobs': need(a, 'machine_id'); return success({ jobs: (await api(ctx, `/gpu/machines/${a.machine_id}/jobs`)).jobs.map(job) });
    case 'job': need(a, 'job_id'); return success(job(await api(ctx, `/gpu/jobs/${a.job_id}`)));
    default: {
      need(a, 'picture_id');
      const p = await api(ctx, `/gpu/pictures/${a.picture_id}`);
      return success(only({ state: p.state, url: p.url, seconds_left: p.secondsLeft, place_in_line: p.place }));
    }
  }
}, { read: true, open: true, chatgpt: false });

tool('riftn_gpu_run', 'Rent a GPU and make Unreal games', 'Rent a GPU machine and work on it, with nothing installed on the person\'s computer. '
  + '`rent` takes an offer_id from riftn_gpu and starts costing real dollars on the person\'s network account: say the price per hour and the hours, and get a clear yes first. `work` runs one task on a machine, `add_hours` keeps it longer, `stop_job` ends a task, `stop` gives the machine back and ends the cost. '
  + 'Tasks for Unreal: `new` makes and builds a C++ project (with your files on top), `build` compiles, `picture` plays the game for a few seconds and brings back a frame, `package` makes a Linux build to download, `python` runs a script in the editor. `run` is any bash command, on every machine. '
  + 'Stop the machine when the work is done. `free_picture` draws concept art or a texture on volunteers\' GPUs at no cost; the picture is shared publicly with that network, so keep private things out of it.', {
  request_id: requestId, action: z.enum(['rent', 'work', 'add_hours', 'stop_job', 'stop', 'free_picture']),
  offer_id: z.string().max(120).optional(), network: z.enum(['vast', 'runpod', 'akash']).optional(), kind: z.enum(['unreal', 'open']).default('unreal'),
  max_usd_per_hour: z.number().min(0.05).max(20).optional().describe('For rent: the price the person agreed to. A machine that costs more is not rented.'),
  hours: z.number().int().min(1).max(12).optional().describe('For rent and add_hours. The machine is given back after this.'), unreal_version: z.string().regex(/^5\.\d{1,2}(\.\d{1,2})?$/).optional(),
  machine_id: recordId.optional(), job_id: recordId.optional(),
  task: z.enum(['new', 'build', 'picture', 'package', 'python', 'run']).optional(), project: z.string().regex(/^[A-Za-z][A-Za-z0-9]{1,19}$/).optional().describe('Name of the Unreal project, for example SkyRunner. Needed for every task but run.'),
  files: z.array(z.object({ path: z.string().min(1).max(300), text: z.string().max(400_000) }).strict()).max(60).optional().describe('Text files to write first. Paths start in the project folder, for example Source/SkyRunner/Hero.cpp.'),
  command: z.string().max(20_000).optional().describe('The bash command for run, or the script for python.'), bring_back: z.array(z.string().max(300)).max(10).optional().describe('Files to return afterwards, for example Saved/Screenshots/**/*.png.'),
  minutes: z.number().int().min(1).max(480).optional().describe('Longest the task may take.'), prompt: z.string().trim().min(3).max(1000).optional(), shape: z.enum(['square', 'wide', 'tall']).default('square'),
}, SCOPE.gpu, async (a, ctx) => ctx.once('gpu', a.request_id, a, async () => {
  const at = `/gpu/machines/${a.machine_id}`;
  switch (a.action) {
    case 'rent': {
      need(a, 'offer_id', 'network', 'max_usd_per_hour', 'hours');
      await ctx.confirm(async () => `Rent a GPU for ${a.hours} ${a.hours === 1 ? 'hour' : 'hours'} at up to ${dollars(a.max_usd_per_hour)} an hour? That is up to ${dollars(a.max_usd_per_hour * a.hours)}, paid by your own network account.`);
      const made = machine(await api(ctx, '/gpu/machines', 'POST', { requestId: a.request_id, network: a.network, offer: a.offer_id, kind: a.kind, hours: a.hours, maxPricePerHour: a.max_usd_per_hour, unrealVersion: a.unreal_version }));
      return success({ ...made, next: a.kind === 'unreal' ? 'Loading Unreal Engine is a big download and can take up to an hour. You can send work now, it starts by itself.' : 'It is ready in a few minutes. You can send work now, it starts by itself.', url: PAGE });
    }
    case 'work':
      need(a, 'machine_id', 'task');
      return success(job(await api(ctx, `${at}/jobs`, 'POST', { requestId: a.request_id, task: a.task, project: a.project, files: a.files, command: a.command, collect: a.bring_back, minutes: a.minutes })));
    case 'add_hours':
      need(a, 'machine_id', 'hours');
      await ctx.confirm(async () => { const m = await api(ctx, at); return `Keep the machine ${a.hours} more ${a.hours === 1 ? 'hour' : 'hours'}? That is up to ${dollars(m.pricePerHour * a.hours)} more, paid by your own network account.`; });
      return success(machine(await api(ctx, `${at}/extend`, 'POST', { hours: a.hours })));
    case 'stop_job': need(a, 'job_id'); return success(job(await api(ctx, `/gpu/jobs/${a.job_id}/stop`, 'POST')));
    case 'stop': need(a, 'machine_id'); return success(machine(await api(ctx, at, 'DELETE')));
    default: {
      need(a, 'prompt');
      const made = await api(ctx, '/gpu/pictures', 'POST', { prompt: a.prompt, shape: a.shape });
      return success({ picture_id: made.id, next: 'Volunteers draw it when it is your turn. That can take a while. Look with riftn_gpu show picture.' });
    }
  }
}), { destructive: true, open: true, chatgpt: false });
