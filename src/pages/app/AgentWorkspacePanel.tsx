import { AgentModerationPanel } from './AgentModerationPanel';
import { askConfirm } from '@/lib/ask';
import { PageRowsLoading, PageSection } from '@/components/app/page-kit/PageKit';
import { useState, type SelectHTMLAttributes } from 'react';
import { ChevronDown } from 'lucide-react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { agentTaskRequest } from '@/lib/agent-tasks';
import type { GrowthReport } from '@/lib/agent-workspace';
import { PERMISSIONS, NEWS_TOPICS, BUILDER_ACTIONS, buildAgentPrompt, receiptText, workspaceCounts, workspaceAvailable, type BuilderAction, type AgentSettings, type WorkspaceOverview, type PlanPreview } from '@/lib/agent-workspace';

import { formatCount } from '@/lib/format-count';
const fieldClass = 'mt-1.5 rounded-xl border-white/20 bg-black/35 text-white placeholder:text-white/50 focus-visible:ring-2 focus-visible:ring-white/40';
const labelClass = 'block text-sm font-medium text-white/80';

/** Native select with the same height, rounding and dark surface as the inputs, and a padded chevron. */
function FieldSelect({ wrapperClassName = '', className = '', ...props }: SelectHTMLAttributes<HTMLSelectElement> & { wrapperClassName?: string }) {
  return <div className={`relative mt-1.5 ${wrapperClassName}`}>
    <select data-theme-control-surface className={`block h-11 w-full appearance-none rounded-xl border border-white/20 bg-black/35 pl-3 pr-10 text-sm text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/40 disabled:cursor-not-allowed disabled:opacity-50 [&>option]:bg-black ${className}`} {...props} />
    <ChevronDown aria-hidden className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-white/60" />
  </div>;
}

function Settings({ wallet, agentId }: { wallet: string; agentId: string }) {
  const { t } = useTranslation();
  const [draft, setDraft] = useState<AgentSettings | null>(null);
  const settings = useQuery({ queryKey: ['agent-controls', wallet, agentId], queryFn: () => agentTaskRequest<{ settings: AgentSettings }>(wallet, { operation: 'workspace_settings', agent_id: agentId }) });
  const value = draft ?? settings.data?.settings;
  const save = useMutation({ mutationFn: () => agentTaskRequest<{ settings: AgentSettings }>(wallet, { operation: 'workspace_save_settings', agent_id: agentId, settings: value }), onSuccess: () => { void settings.refetch(); } });
  const change = (patch: Partial<AgentSettings>) => { if (value) setDraft({ ...value, ...patch }); save.reset(); };
  if (!value) return settings.error ? <p role="alert">{settings.error.message}</p> : <PageRowsLoading rows={1} bare oneLine label={t('common.loading', 'Loading…')} className="border-t border-white/10 py-4" />;
  return <details className="space-y-4 border-t border-white/10 pt-4">
    <summary className="flex cursor-pointer items-center justify-between gap-3 py-3 font-medium text-white">{t('agents.workspace.controls', 'Voice, permissions and news')}</summary>
    <div className="flex flex-wrap gap-2">{(['autonomous', 'approval', 'draft'] as const).map(mode => <Button key={mode} size="sm" variant={value.mode === mode ? 'default' : 'outline'} aria-pressed={value.mode === mode} onClick={() => change({ mode })}>{t(`agents.workspace.${mode}`, { defaultValue: mode === 'autonomous' ? 'Autonomous' : mode === 'approval' ? 'Approve first' : 'Draft only' })}</Button>)}</div>
    <div className="grid gap-2 sm:grid-cols-2">{PERMISSIONS.map(([tool, label]) => <label key={tool} className="flex items-center gap-2.5 text-sm text-white/85"><input type="checkbox" className="h-4 w-4 shrink-0 accent-white" checked={value.permissions.includes(tool)} onChange={event => change({ permissions: event.target.checked ? [...value.permissions, tool] : value.permissions.filter(item => item !== tool) })} />{t(`agents.workspace.${tool}`, label)}</label>)}</div>
    <label className={labelClass}>{t('agents.workspace.voice', 'Voice and tone')}<Textarea data-theme-control-surface className={fieldClass} value={value.voice} maxLength={1000} onChange={event => change({ voice: event.target.value })} /></label>
    <label className={labelClass}>{t('agents.workspace.knowledge', 'What it should know')}<Textarea data-theme-control-surface className={fieldClass} value={value.knowledge} maxLength={12000} onChange={event => change({ knowledge: event.target.value })} /></label>
    <label className={labelClass}>{t('agents.workspace.blocked', 'Blocked topics, separated by commas')}<Input data-theme-control-surface className={`h-11 ${fieldClass}`} value={value.blocked_topics.join(', ')} onChange={event => change({ blocked_topics: event.target.value.split(',').map(item => item.trim()).filter(Boolean) })} /></label>
    <label className="flex items-center gap-2.5 text-sm text-white/85"><input type="checkbox" className="h-4 w-4 shrink-0 accent-white" checked={value.news_enabled} onChange={event => change({ news_enabled: event.target.checked })} />{t('agents.workspace.liveNews', 'React to the news on its own')}</label>
    <div className="flex flex-wrap gap-2">{NEWS_TOPICS.map(topic => <Button key={topic} size="sm" variant={value.news_topics.includes(topic) ? 'default' : 'outline'} aria-pressed={value.news_topics.includes(topic)} onClick={() => change({ news_topics: value.news_topics.includes(topic) ? value.news_topics.length > 1 ? value.news_topics.filter(item => item !== topic) : value.news_topics : value.news_topics.length < 3 ? [...value.news_topics, topic] : value.news_topics })}>{t(`agents.workspace.news.${topic}`, topic)}</Button>)}</div>
    <p className="text-sm text-white/70">{t('agents.workspace.newsHelp', 'Up to three topics')}</p>
    <label className={labelClass}>{t('agents.workspace.webhook', "Discord alert webhook (optional)")}<Input data-theme-control-surface className={`h-11 ${fieldClass}`} type="password" autoComplete="off" value={value.alert_webhook} maxLength={300} onChange={event => change({ alert_webhook: event.target.value })} /></label>
    <p className="text-sm text-white/70">{t('agents.workspace.webhookHelp', "Tells you when something needs approval or fails, at most once an hour. Leave blank to turn off.")}</p>
    <Button disabled={save.isPending} onClick={() => save.mutate()}>{t('common.save', 'Save')}</Button>
    {save.isSuccess && <p role="status">{t('agents.workspace.saved', 'Settings saved.')}</p>}
    {(save.error || settings.error) && <p role="alert">{(save.error || settings.error)?.message}</p>}
  </details>;
}

export function AgentWorkspacePanel({ wallet }: { wallet: string }) {
  const client = useQueryClient();
  const capability = useQuery({
    queryKey: ['agent-workspace-capabilities', wallet],
    queryFn: async () => {
      try {
        return await agentTaskRequest<{ workspace: boolean; version: number }>(wallet, { operation: 'workspace_capabilities' });
      } catch {
        // Production may still run the older function, or its migration may
        // not be available yet. Existing agent/task controls remain mounted.
        // Once it did answer, a refresh that fails keeps the workspace.
        return client.getQueryData<{ workspace: boolean; version: number }>(['agent-workspace-capabilities', wallet]) ?? null;
      }
    },
    retry: false,
    staleTime: 60_000,
  });
  if (capability.isPending) return <PageSection flush><PageRowsLoading rows={4} className="px-4 py-3" /></PageSection>;
  return workspaceAvailable(capability.data) ? <AgentWorkspaceContent wallet={wallet} /> : null;
}

function AgentWorkspaceContent({ wallet }: { wallet: string }) {
  const { t } = useTranslation();
  const client = useQueryClient();
  const [selected, setSelected] = useState('');
  const [prompt, setPrompt] = useState('');
  const [templateId, setTemplateId] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [published, setPublished] = useState(false);
  const [requestId, setRequestId] = useState(() => crypto.randomUUID());
  const [filter, setFilter] = useState('all');
  const [action, setAction] = useState<BuilderAction>('post');
  const [topic, setTopic] = useState('');
  const [cadence, setCadence] = useState('daily');
  const overview = useQuery({ queryKey: ['agent-workspace', wallet], queryFn: () => agentTaskRequest<WorkspaceOverview>(wallet, { operation: 'workspace_overview' }) });
  const agentId = overview.data?.agents.some(agent => agent.id === selected) ? selected : overview.data?.agents[0]?.id;
  const facts = Object.entries(workspaceCounts(overview.data)).filter(([, count]) => count > 0);
  const report = useMutation({ mutationFn: () => agentTaskRequest<GrowthReport>(wallet, { operation: 'workspace_report', agent_id: agentId }) });
  const refresh = () => { void overview.refetch(); client.invalidateQueries({ queryKey: ['agent-tasks', wallet] }); };
  const preview = useMutation({ mutationFn: () => agentTaskRequest<PlanPreview>(wallet, { operation: 'workspace_preview', agent_id: agentId, prompt, timezone: Intl.DateTimeFormat().resolvedOptions().timeZone }) });
  const run = useMutation({ mutationFn: () => agentTaskRequest(wallet, { operation: 'create', agent_id: agentId, prompt, template_id: templateId, request_id: requestId, timezone: Intl.DateTimeFormat().resolvedOptions().timeZone }), onSuccess: refresh });
  const template = useMutation({ mutationFn: () => agentTaskRequest(wallet, { operation: 'workspace_save_template', agent_id: agentId, name, prompt, published }), onSuccess: refresh });
  const review = useMutation({ mutationFn: ({ id, agent, approve }: { id: string; agent: string; approve: boolean }) => agentTaskRequest(wallet, { operation: approve ? 'workspace_approve' : 'workspace_reject', agent_id: agent, receipt_id: id }), onSettled: refresh });
  const reverse = useMutation({ mutationFn: ({ id, agent }: { id: string; agent: string }) => agentTaskRequest(wallet, { operation: 'workspace_reverse', agent_id: agent, receipt_id: id }), onSettled: refresh });
  const changePrompt = (text: string) => { setPrompt(text); setTemplateId(null); setRequestId(crypto.randomUUID()); preview.reset(); run.reset(); template.reset(); };
  const receipts = overview.data?.receipts.filter(receipt => (filter === 'all' || receipt.status === filter) && (!selected || receipt.agent_id === selected)) ?? [];
  if (overview.isPending) return <PageSection flush><PageRowsLoading rows={4} className="px-4 py-3" /></PageSection>;
  return <section data-kit-section className="space-y-5 rounded-xl bg-zinc-900 p-4 text-white">
    <h2 className="text-lg font-semibold">{t('agents.workspace.title', 'Agent workspace')}</h2>
    {facts.length > 0 && <p className="text-sm text-white/70">{facts.map(([key, count]) => `${t(`agents.workspace.count.${key}`, key)}: ${formatCount(count)}`).join(' · ')}</p>}
    {overview.data?.alerts.length ? <details open className="space-y-2 border-t border-white/10 pt-1"><summary className="flex cursor-pointer items-center justify-between gap-3 py-3 font-medium text-white">{t('agents.workspace.alerts', 'Needs attention')} ({overview.data.alerts.length})</summary>{overview.data.alerts.map(alert => <p key={alert.id} role="alert" className="py-1 text-sm">{alert.message}</p>)}</details> : null}
    <label className={labelClass}>{t('agents.workspace.agent', 'Agent')}<FieldSelect disabled={!overview.data?.agents.length} value={agentId ?? ''} onChange={event => { setSelected(event.target.value); preview.reset(); run.reset(); report.reset(); setRequestId(crypto.randomUUID()); }}>{overview.data?.agents.map(agent => <option key={agent.id} value={agent.id}>@{agent.name}</option>)}{!overview.data?.agents.length && <option value="">{t('agents.tasks.createFirst')}</option>}</FieldSelect></label>
    {agentId && <Settings key={agentId} wallet={wallet} agentId={agentId} />}
    {agentId && <AgentModerationPanel key={`moderate-${agentId}`} wallet={wallet} agentId={agentId} refresh={refresh} />}
    <Button variant="outline" size="sm" disabled={!agentId || report.isPending} onClick={() => report.mutate()}>{t('agents.workspace.growth', 'Check follower growth')}</Button>
    {report.data && <p className="text-sm">{t('agents.workspace.growthResult', { defaultValue: '{{followers}} followers · {{following}} following', ...report.data })} · {report.data.follower_change === null ? t('agents.workspace.baseline', 'Check again later to see the change.') : t('agents.workspace.growthChange', { defaultValue: 'Follower change: {{count}} since {{time}}', count: report.data.follower_change, time: new Date(report.data.previous_at!).toLocaleString() })}</p>}
    {report.error && <p role="alert">{report.error.message}</p>}
    <details className="space-y-4 border-t border-white/10 pt-1"><summary className="flex cursor-pointer items-center justify-between gap-3 py-3 font-medium text-white">{t('agents.workspace.library', 'New task from a template')}</summary>
      <div className="flex flex-wrap gap-2">{overview.data?.templates.filter(item => item.id !== 'growth').map(item => <Button key={item.id} size="sm" variant={templateId === item.id ? 'default' : 'outline'} aria-pressed={templateId === item.id} onClick={() => { changePrompt(item.prompt); setTemplateId(item.id); }}>{item.name}{item.published ? ' · ' + t('agents.workspace.shared', 'Shared') : ''}</Button>)}</div>
      <div className="grid gap-4 sm:grid-cols-3">
        <label className={labelClass}>{t('agents.workspace.action', 'Action')}<FieldSelect value={action} onChange={event => setAction(event.target.value as BuilderAction)}>{BUILDER_ACTIONS.map(item => <option key={item} value={item}>{t(`agents.workspace.builder.${item}`, { defaultValue: item === 'news' ? 'React to news' : item === 'reply' ? 'Reply to recent posts' : item === 'curate' ? 'Like relevant posts' : 'Write a post' })}</option>)}</FieldSelect></label>
        <label className={labelClass}>{t('agents.workspace.subject', 'Topic or reply style')}<Input data-theme-control-surface className={`h-11 ${fieldClass}`} value={topic} maxLength={500} onChange={event => setTopic(event.target.value)} /></label>
        <label className={labelClass}>{t('agents.workspace.schedule', 'Schedule')}<FieldSelect disabled={action === 'reply'} value={action === 'reply' ? 'once' : cadence} onChange={event => setCadence(event.target.value)}>{['once', 'daily', ...(action === 'curate' ? [] : ['twice'])].map(item => <option key={item} value={item}>{t(`agents.workspace.cadence.${item}`, { defaultValue: item === 'once' ? 'Once' : item === 'daily' ? 'Daily' : 'Twice daily' })}</option>)}</FieldSelect></label>
      </div>
      <Button variant="outline" size="sm" disabled={!topic.trim()} onClick={() => changePrompt(buildAgentPrompt(action, topic, cadence))}>{t('agents.workspace.useBuilder', 'Write it for me')}</Button>
      <Textarea data-theme-control-surface className={`min-h-28 ${fieldClass}`} aria-label={t('agents.tasks.instructions', 'Instructions')} placeholder={t('agents.tasks.examples')} value={prompt} maxLength={4000} onChange={event => changePrompt(event.target.value)} />
      <div className="flex flex-wrap gap-2"><Button disabled={!agentId || !prompt.trim() || preview.isPending} onClick={() => preview.mutate()}>{t('agents.workspace.simulate', 'Try it')}</Button><Button variant="outline" disabled={!agentId || !prompt.trim() || run.isPending || run.isSuccess} onClick={() => run.mutate()}>{t('agents.tasks.run', 'Run task')}</Button></div>
      {preview.data && <div className="rounded-xl bg-white/5 p-3 text-sm"><p>{preview.data.plan.summary}</p><p>{preview.data.message}</p>{preview.data.checks.map((check, index) => <p key={index}>{t(`agents.workspace.${check.tool}`, check.tool)} · {check.audience} · {check.permission ?? t('agents.workspace.allowed', 'Allowed')}</p>)}</div>}
      {run.isSuccess && <p role="status">{t('agents.tasks.queued', 'Task queued.')}</p>}
      {preview.data?.draft && <blockquote className="whitespace-pre-wrap rounded-xl bg-white/5 p-4">{preview.data.draft}</blockquote>}
      {prompt.trim() && <>
      <Input data-theme-control-surface className={`h-11 ${fieldClass}`} aria-label={t('agents.workspace.templateName', 'Template name')} placeholder={t('agents.workspace.templateName', 'Template name')} value={name} maxLength={80} onChange={event => setName(event.target.value)} />
      <label className="flex items-center gap-2.5 text-sm text-white/85"><input type="checkbox" className="h-4 w-4 shrink-0 accent-white" checked={published} onChange={event => setPublished(event.target.checked)} />{t('agents.workspace.share', 'Share this template with other Agents users')}</label>
      <Button size="sm" variant="outline" disabled={!name.trim() || !prompt.trim() || template.isPending || template.isSuccess} onClick={() => template.mutate()}>{t('agents.workspace.saveTemplate', 'Save template')}</Button>
      </>}
      {template.isSuccess && <p role="status">{t('agents.workspace.templateSaved', 'Template saved.')}</p>}
    </details>
    <details className="space-y-4 border-t border-white/10 pt-1"><summary className="flex cursor-pointer items-center justify-between gap-3 py-3 font-medium text-white">{t('agents.workspace.history', 'Drafts and history')}</summary>
      <FieldSelect wrapperClassName="w-full sm:w-56" aria-label={t('agents.workspace.filter', 'Filter activity')} value={filter} onChange={event => setFilter(event.target.value)}>{['all', 'draft', 'approval', 'succeeded', 'failed', 'uncertain', 'blocked', 'rejected'].map(status => <option key={status} value={status}>{t(`agents.workspace.status.${status}`, status)}</option>)}</FieldSelect>
      {receipts.some(receipt => receipt.reversal) && <p className="text-sm text-white/70">{t('agents.workspace.reversalHelp', "Undo hides posts, deletes comments for good, and takes back likes and follows. Views, sent notifications and mints can't be undone.")}</p>}
      {!receipts.length && <p className="text-sm">{t('agents.workspace.empty', 'No matching activity yet.')}</p>}
      {receipts.map(receipt => <article key={receipt.id} className="space-y-2 border-t border-white/10 pt-3 text-sm"><p>{t(`agents.workspace.${receipt.tool}`, receipt.tool)} · {t(`agents.workspace.status.${receipt.status}`, receipt.status)} · {new Date(receipt.created_at).toLocaleString()}</p><p className="whitespace-pre-wrap break-words text-white/80">{receiptText(receipt.arguments)}</p>{receipt.result?.error && <p>{receipt.result.error}</p>}{receipt.reversal && <Button size="sm" variant="outline" disabled={reverse.isPending} onClick={async () => { if (await askConfirm(receipt.reversal + '?', { body: t('agents.workspace.confirmCorrection', 'This changes the published activity. Comment deletion cannot be undone.'), action: receipt.reversal, danger: true })) reverse.mutate({ id: receipt.id, agent: receipt.agent_id }); }}>{receipt.reversal}</Button>}{receipt.rollback_status && <p>{t('agents.workspace.correction', 'Correction')}: {receipt.rollback_status}</p>}{receipt.alert_delivery && <p>{t('agents.workspace.alert', 'Alert')}: {receipt.alert_delivery}</p>}{['draft', 'approval'].includes(receipt.status) && <div className="flex gap-2"><Button size="sm" disabled={review.isPending} onClick={() => review.mutate({ id: receipt.id, agent: receipt.agent_id, approve: true })}>{t('agents.workspace.approve', 'Approve')}</Button><Button size="sm" variant="outline" disabled={review.isPending} onClick={() => review.mutate({ id: receipt.id, agent: receipt.agent_id, approve: false })}>{t('agents.workspace.reject', 'Reject')}</Button></div>}</article>)}
    </details>
    {[overview.error, preview.error, run.error, template.error, review.error, reverse.error].filter(Boolean).map((error, index) => <p key={index} role="alert">{error?.message}</p>)}
  </section>;
}
