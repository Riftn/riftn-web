/**
 * An app and the conversation about it, side by side, for the person who made
 * it. Phone: the app on top, the conversation and the box under it. Desktop:
 * your other apps, the conversation, then the app.
 */
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { ArrowLeft, Maximize2, Minimize2, Plus } from 'lucide-react';
import { toast } from 'sonner';

import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { ButtonLoader } from '@/components/app/DeHubLoader';
import { BuilderComposer } from '@/components/builder/BuilderComposer';
import { useAppTheme } from '@/contexts/ThemeContext';
import { useSurfaceDraft } from '@/hooks/use-surface-draft';
import { isLightChoice } from '@/lib/theme-light';
import { isCanvasTheme } from '@/lib/canvas-themes';
import { BUILDER_BUSY, builderApi, readBuilderAnswer, type BuilderProject } from '@/lib/builder/api';

export function BuilderWorkshop({ project: first, onChanged, onManage, children }: {
  project: BuilderProject;
  /** A new version is ready: load it. */
  onChanged: () => void;
  onManage: () => void;
  /** The app itself. */
  children: ReactNode;
}) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const cache = useQueryClient();
  const id = first.id;
  const [text, setText] = useSurfaceDraft(`builder-workshop:${id}`, '');
  const [sending, setSending] = useState(false);
  const [full, setFull] = useState(false);
  const { theme, themeChoice } = useAppTheme();
  const isLight = isLightChoice(themeChoice);
  const scenic = isCanvasTheme(theme);
  const wash = isLight ? 'bg-[rgba(0,0,0,0.07)]' : 'bg-[rgba(255,255,255,0.1)]';
  const talk = useRef<HTMLDivElement>(null);

  const { data } = useQuery({
    queryKey: ['builder-project', id],
    queryFn: () => builderApi.get(id),
    // A build or a change takes a minute or two.
    refetchInterval: (query) => (BUILDER_BUSY.has(query.state.data?.project.status ?? '') ? 4_000 : false),
  });
  const { data: mine } = useQuery({ queryKey: ['builder-mine'], queryFn: () => builderApi.list(), staleTime: 60_000 });

  const project = data?.project ?? first;
  const busy = BUILDER_BUSY.has(project.status);
  const messages = (data?.messages ?? []).filter((m) => m.role !== 'log');

  const version = useRef(first.version);
  useEffect(() => {
    if (project.version === version.current) return;
    version.current = project.version;
    onChanged();
    cache.invalidateQueries({ queryKey: ['builder-mine'] });
  }, [project.version, onChanged, cache]);

  // The newest line stays in view.
  useEffect(() => {
    talk.current?.scrollTo({ top: talk.current.scrollHeight });
  }, [messages.length, busy]);

  const send = async (content: string, model?: string) => {
    setSending(true);
    try {
      await builderApi.send(id, content, model);
      setText.complete(content, '');
      await cache.invalidateQueries({ queryKey: ['builder-project', id] });
    } catch (e) {
      if ((e as { status?: number }).status === 402) navigate('/builder?topup=1');
      else toast.error(e instanceof Error ? e.message : String(e));
    } finally {
      setSending(false);
    }
  };

  const name = project.version > 0 ? project.name : t('builder.newApp');

  return (
    <div data-builder-workshop className="flex h-full flex-col lg:flex-row">
      <aside className={cn('hidden w-56 shrink-0 flex-col gap-1 overflow-y-auto border-r border-white/10 p-3', !full && 'lg:flex')}>
        <Button asChild variant="secondary" className="mb-2 h-10 rounded-lg">
          <Link to="/builder"><Plus className="h-4 w-4" />{t('builder.newApp')}</Link>
        </Button>
        {mine?.projects.map((app) => (
          <Link
            key={app.id}
            to={`/builder/preview/${app.id}`}
            aria-current={app.id === id ? 'page' : undefined}
            className={cn('flex items-center gap-2 rounded-lg px-3 py-2.5 text-[14px]', app.id === id ? cn(wash, 'font-semibold') : 'hover:bg-white/5')}
          >
            <span aria-hidden>{app.emoji}</span>
            <span className="truncate">{app.version > 0 ? app.name : t('builder.newApp')}</span>
          </Link>
        ))}
      </aside>

      <section className="contents lg:flex lg:min-h-0 lg:flex-1 lg:flex-row-reverse">
        <div className="contents lg:flex lg:min-w-0 lg:flex-1 lg:flex-col">
          <header className="flex shrink-0 items-center gap-2 px-3 py-2">
            <Button variant="ghost" size="icon" aria-label={t('common.back', 'Back')} onClick={() => navigate('/builder')} className={cn('h-10 w-10', !full && 'lg:hidden')}>
              <ArrowLeft className="h-5 w-5" />
            </Button>
            <h1 className="min-w-0 flex-1 truncate text-[16px] font-semibold lg:px-1">{name}</h1>
            {project.version > 0 && (
              <>
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label={full ? t('builder.backToChat') : t('builder.fullScreen')}
                  title={full ? t('builder.backToChat') : t('builder.fullScreen')}
                  onClick={() => setFull(!full)}
                  className="h-10 w-10"
                >
                  {full ? <Minimize2 className="h-5 w-5" /> : <Maximize2 className="h-5 w-5" />}
                </Button>
                <Button variant="secondary" onClick={onManage} className="h-9 rounded-lg px-3 text-[14px]">{t('builder.manage.open')}</Button>
              </>
            )}
          </header>
          <div className={cn('relative min-h-0 overflow-hidden lg:flex-1 lg:px-3 lg:pb-3', full ? 'flex-1' : 'h-[46%] shrink-0 px-3 lg:h-auto')}>
            <div className={cn('h-full overflow-hidden border', isLight ? 'border-[rgba(0,0,0,0.12)]' : 'border-[rgba(255,255,255,0.12)]', full ? 'lg:rounded-xl' : 'rounded-xl')}>
              {project.version > 0 ? children : busy ? <div className="grid h-full place-items-center"><ButtonLoader size={32} /></div> : null}
            </div>
          </div>
        </div>

        <div className={cn('min-h-0 flex-1 flex-col lg:w-[360px] lg:flex-none lg:border-r lg:border-white/10', full ? 'hidden' : 'flex')}>
          <div ref={talk} role="log" className={cn('min-h-0 flex-1 overflow-y-auto text-[14px] leading-5', scenic ? 'p-3' : 'p-4')}>
            <div data-scene-pane={scenic || undefined} className="space-y-3">
            {messages.map((m) => {
              if (m.role === 'user') return <p key={m.id} className={cn('ml-auto w-fit max-w-[85%] whitespace-pre-wrap break-words rounded-xl px-3 py-2', wash)}>{m.content}</p>;
              const answer = readBuilderAnswer(m.content);
              return (
                <div key={m.id} className="max-w-[92%] break-words">
                  <p>{answer.failed ? t('builder.buildFailed') : answer.text || t('builder.done')}</p>
                  {answer.cost && <p className="mt-0.5 text-[12px] text-muted-foreground">{answer.cost}</p>}
                </div>
              );
            })}
            {busy && <p role="status" className="animate-pulse text-muted-foreground">{t(project.version > 0 ? 'builder.updating' : 'builder.building')}</p>}
            </div>
          </div>
          <div className="shrink-0 px-3 pb-[max(12px,env(safe-area-inset-bottom))]">
            <BuilderComposer
              value={text}
              onChange={setText}
              onSend={send}
              placeholder={t('builder.changeSomething')}
              action={t('common.send', 'Send')}
              sending={sending}
              disabled={busy}
            />
          </div>
        </div>
      </section>
    </div>
  );
}
