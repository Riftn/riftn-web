/**
 * Riftn Builder, at riftn.com/builder.
 *
 * Start from an example or describe your own. Building opens the new app's own
 * page (/builder/preview/:id), where the app stays on screen while its owner
 * asks for changes. The same apps can be built and changed by asking
 * @assistant in Messages.
 */
import { useRef, useState, type ReactNode } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import X from '@/components/ui/cut-icons/close';

import { cn } from '@/lib/utils';
import { SEOHead } from '@/components/SEOHead';
import { useAuth } from '@/contexts/AuthContext';
import dehubIcon from '@/assets/dehub-logo-compact.png';
import { useAppTheme } from '@/contexts/ThemeContext';
import { useSurfaceDraft } from '@/hooks/use-surface-draft';
import { isCanvasTheme } from '@/lib/canvas-themes';
import { isLightChoice } from '@/lib/theme-light';
import { Button } from '@/components/ui/button';
import { BuilderComposer } from '@/components/builder/BuilderComposer';
import { BuilderModelPicker } from '@/components/builder/BuilderModelPicker';
import { builderApi } from '@/lib/builder/api';
import { BUILDER_CATEGORIES, BUILDER_EXAMPLES, exampleArtUrl, type BuilderCategory } from '@/lib/builder/examples';
import { fetchBuilderShowcase } from '@/lib/miniapp/registry';

const GRID = 'grid grid-cols-2 gap-x-3 gap-y-4 sm:grid-cols-3 lg:grid-cols-5';

export default function BuilderPage() {
  const { t } = useTranslation();
  const { theme, themeChoice } = useAppTheme();
  const isLight = isLightChoice(themeChoice);
  // Over live scenery the page sits on the theme's own glass, not on dark boxes.
  const scenic = isCanvasTheme(theme);
  const ink = isLight ? 'text-[#1a1a1a]' : 'text-[#fff]';
  const dim = isLight ? 'text-[#5a5a5a]' : scenic ? 'text-zinc-300' : 'text-[#a0a0a6]';
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { isAuthenticated, openLoginModal } = useAuth() as { isAuthenticated: boolean; openLoginModal: () => void };
  const [prompt, setPrompt] = useSurfaceDraft('pages/app/BuilderPage.tsx:prompt', '');
  const [category, setCategory] = useState<BuilderCategory | 'all'>('all');
  const [sending, setSending] = useState(false);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const { data: showcase } = useQuery({ queryKey: ['builder-showcase'], queryFn: fetchBuilderShowcase, staleTime: 300_000 });
  const { data: mine } = useQuery({ queryKey: ['builder-mine'], queryFn: () => builderApi.list(), enabled: isAuthenticated, staleTime: 60_000 });

  const build = async (text: string, model?: string) => {
    if (!isAuthenticated) return openLoginModal();
    setSending(true);
    try {
      const { projectId } = await builderApi.create(text, model);
      setPrompt.complete(prompt, '');
      queryClient.invalidateQueries({ queryKey: ['builder-mine'] });
      navigate(`/builder/preview/${projectId}`);
    } catch (e) {
      if ((e as { status?: number }).status === 402) navigate('/builder?topup=1', { replace: true });
      else toast.error(e instanceof Error ? e.message : String(e));
    } finally {
      setSending(false);
    }
  };

  const heading = (text: string, link?: ReactNode) => (
    <div className="mb-3 mt-10 flex items-center justify-between gap-3">
      <h2 className={cn('text-[18px] font-bold', ink)}>{text}</h2>
      {link}
    </div>
  );
  const pictureEdge = isLight ? 'border-[rgba(0,0,0,0.12)]' : 'border-[rgba(255,255,255,0.12)]';

  return (
    <div className="relative z-[1] flex h-[100dvh] flex-col bg-[#000]" data-builder-surface data-builder-backdrop data-glass-page data-theme-page-surface>
      <SEOHead
        title={t('copy.6da423db4ed2', { defaultValue: 'Builder: Build Apps with AI on Riftn' })}
        description={t('copy.001cab7d69a2', { defaultValue: 'Tell @assistant what you want in your Riftn messages. It builds the app, hosts it and sends you a link anyone can open.' })}
        url="https://riftn.com/builder"
        image="https://riftn.com/og/builder.jpg"
      />

      <header className="flex shrink-0 items-center justify-between p-4 sm:p-5">
        <div className="flex items-center gap-2.5">
          <img src={dehubIcon} alt="" className={cn('h-7 w-7 object-contain', isLight && 'invert')} />
          <span className={cn('text-[20px] font-bold tracking-tight', ink)}>{t('copy.090940e73258', { defaultValue: 'Builder' })}</span>
        </div>
        <Button type="button" variant="secondary" size="icon" onClick={() => navigate('/app')} aria-label={t('common.close')} className="h-11 w-11 rounded-xl">
          <X className="h-5 w-5" />
        </Button>
      </header>

      {/* The page scrolls above the box, so no line of it shows under or behind it. */}
      <div className="min-h-0 flex-1 overflow-y-auto">
      <main className="mx-auto w-full max-w-5xl px-4 pb-4 pt-2 sm:px-5 sm:pt-6">
        <div data-scene-pane={scenic || undefined}>
          <h1 className={cn('text-[26px] font-bold leading-tight tracking-tight sm:text-[32px]', ink)}>{t('builder.studioTitle')}</h1>
          <div className="-mx-4 mt-4 flex gap-2 overflow-x-auto px-4 [scrollbar-width:none] sm:mx-0 sm:flex-wrap sm:px-0 [&::-webkit-scrollbar]:hidden">
            {(['all', ...BUILDER_CATEGORIES] as const).map((id) => (
              <button key={id} type="button" data-kit-chip aria-pressed={category === id} data-active={category === id || undefined} onClick={() => setCategory(id)} className="shrink-0">
                {t(`builder.category.${id}`)}
              </button>
            ))}
          </div>
          <div className={cn('mt-4', GRID)}>
            {BUILDER_EXAMPLES.filter((example) => category === 'all' || example.category === category).map((example) => (
              <button
                key={example.id}
                type="button"
                data-builder-example={example.id}
                onClick={() => {
                  setPrompt(t(`builder.example.${example.id}.prompt`));
                  inputRef.current?.focus();
                }}
                className="text-left transition-transform active:scale-[0.97]"
              >
                <img src={exampleArtUrl(example)} alt="" className={cn('aspect-[10/7] w-full rounded-xl border object-cover', pictureEdge)} />
                <span className={cn('mt-2 block truncate text-[14px] font-semibold', ink)}>{t(`builder.example.${example.id}.name`)}</span>
              </button>
            ))}
          </div>

          {!!mine?.projects.length && (
            <section>
              {heading(t('builder.yourApps'))}
              <div className="grid gap-1 sm:grid-cols-2 lg:grid-cols-3">
                {mine.projects.slice(0, 12).map((app) => (
                  <Link key={app.id} to={`/builder/preview/${app.id}`} className={cn('flex items-center gap-3 rounded-lg py-2 text-[14px] font-semibold', ink)}>
                    <span aria-hidden className={cn('grid h-10 w-10 shrink-0 place-items-center rounded-lg text-[20px]', isLight ? 'bg-[rgba(0,0,0,0.06)]' : 'bg-[rgba(255,255,255,0.08)]')}>{app.emoji}</span>
                    <span className="truncate">{app.version > 0 ? app.name : t('builder.newApp')}</span>
                  </Link>
                ))}
              </div>
            </section>
          )}

          {!!showcase?.length && (
            <section>
              {heading(t('builder.builtThisWeek'), <Link to="/apps" className={cn('text-[14px] hover:underline', dim)}>{t('builder.seeAllApps')}</Link>)}
              <div className={GRID}>
                {showcase.map((app) => (
                  <a key={app.slug} href={app.home_url} target="_blank" rel="noopener noreferrer">
                    <div className={cn('grid aspect-[10/7] place-items-center rounded-xl border', pictureEdge)} style={{ background: app.splash_background_color ?? 'rgba(128,128,128,0.2)' }}>
                      {app.icon_url && <img src={app.icon_url} alt="" loading="lazy" className="h-14 w-14 rounded-xl object-cover" />}
                    </div>
                    <p className={cn('mt-2 truncate text-[14px] font-semibold', ink)}>{app.name}</p>
                  </a>
                ))}
              </div>
            </section>
          )}
        </div>

        {isAuthenticated && (
          <div className="mx-auto mt-10 max-w-xl">
            <BuilderModelPicker isLight={isLight} scenic={scenic} />
          </div>
        )}
      </main>
      </div>

      <div
        className="mx-auto w-full max-w-5xl shrink-0 px-3 pb-[max(12px,env(safe-area-inset-bottom))] pt-2 sm:px-5"
      >
        <BuilderComposer
          inputRef={inputRef}
          value={prompt}
          onChange={setPrompt}
          onSend={build}
          placeholder={t('builder.describeOwn')}
          action={t('builder.build')}
          sending={sending}
        />
      </div>
    </div>
  );
}
