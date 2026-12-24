import { useTranslation as _useCopy } from 'react-i18next';
import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '@/contexts/AuthContext';
import { useAppTheme } from '@/contexts/ThemeContext';
import { planKey } from '@/components/pricing/plan-key';
import { PricingSection } from '@/components/pricing/PricingSection';
import { SubscriptionCreditsPill } from '@/components/app/credits/SubscriptionCreditsWidget';
import { CreatorStudio } from '@/components/app/creator/studio/CreatorStudio';
import { MarketingWorkspace } from '@/components/app/creator/MarketingWorkspace';
import { useMarketingHandoff } from '@/hooks/use-marketing-handoff';
import { ModelMarquee } from '@/components/app/creator/ModelMarquee';
import dehubIcon from '@/assets/dehub-logo-compact.png';
import { ArrowUpRight, Bot, ChevronDown, ChevronRight, Clapperboard, Compass, Film, GraduationCap, ImageIcon, Mic2, PanelsTopLeft, PenTool, Smartphone, Tag, Wand2, Workflow } from "lucide-react";
import Blocks from "@/components/ui/cut-icons/apps";
import Megaphone from "@/components/ui/cut-icons/advertising";
import Music2 from "@/components/ui/cut-icons/music";
import Users from "@/components/ui/cut-icons/communities";

import { cn } from '@/lib/utils';
import { useIsDesktopViewport } from '@/hooks/use-is-desktop';
import { GlowTabs } from '@/components/app/page-kit/GlowTabs';
import { KitButton } from '@/components/app/page-kit/PageKit';
import { CharactersLibrary } from '@/components/app/characters/CharactersLibrary';
import '@/styles/creator-page.css';
import { GenerationMosaic } from '@/components/app/creator/GenerationMosaic';
import { CreatorBento, CreatorHeroWall, MediumDoors } from '@/components/app/creator/CreatorStage';

const ScrollerRail = lazy(() => import('@/components/app/navigation/ScrollerMenu').then(m => ({ default: m.ScrollerRail })));

/** Every section lines up with the composer. */
const COLUMN = 'relative mx-auto w-full max-w-[1072px] px-3 pb-8 sm:px-4';
type Preset = 'image' | 'edit' | 'video' | 'song' | 'poster' | 'skills' | 'chat' | 'voice';
type ToolAction = { kind: 'assistant'; preset: Preset } | { kind: 'navigate'; to: string };

interface Tool {
  id: string;
  nameKey: string;
  labelKey: string;
  descriptionKey: string;
  icon: React.ComponentType<{ className?: string }>;
  isNew?: boolean;
  action: ToolAction;
}

const navItems = ['Explore', 'Image', 'Video', 'Audio', 'Characters', 'Studio', 'Marketing', 'Agents', 'Apps'] as const;
/** One glyph per menu row, like a native app menu. */
const MENU_ICONS: Record<typeof navItems[number], React.ComponentType<{ className?: string }>> = {
  Explore: Compass, Image: ImageIcon, Video: Film, Audio: Music2, Characters: Users, Studio: Clapperboard, Marketing: Megaphone, Agents: Bot, Apps: Blocks,
};

/** The page's tabs. `?tab=characters` opens one straight away. */
const SECTIONS = [
  { id: 'explore', labelKey: 'creator.navExplore' },
  { id: 'characters', labelKey: 'creator.toolCharacters' },
  { id: 'library', labelKey: 'creator.yourGenerations' },
  { id: 'campaigns', labelKey: 'creator.navMarketing' },
  { id: 'tools', labelKey: 'creator.moreTools' },
] as const;
type Section = typeof SECTIONS[number]['id'];
const sectionFrom = (search: string): Section => {
  const wanted = new URLSearchParams(search).get('tab');
  return SECTIONS.find((entry) => entry.id === wanted)?.id ?? 'explore';
};

/* Nav values are ids: they stay English and are translated where they are drawn. */
const NAV_KEYS: Record<string, string> = {
  Explore: 'creator.navExplore',
  Image: 'creator.navImage',
  Video: 'creator.navVideo',
  Audio: 'creator.navAudio',
  Characters: 'creator.toolCharacters',
  Studio: 'creator.moreTools',
  Marketing: 'creator.navMarketing',
  Agents: 'creator.navAgents',
  Apps: 'creator.navApps',
};

const tools: Tool[] = [
  {
    id: 'remake', nameKey: 'creator.toolRemake', labelKey: 'creator.navVideo',
    descriptionKey: 'creator.toolMaboroshiDesc', icon: Clapperboard, isNew: true,
    action: { kind: 'navigate', to: '/creator/remake' },
  },
  {
    id: 'builder',
    nameKey: 'creator.toolBuilder',
    labelKey: 'creator.navApps',
    descriptionKey: 'creator.toolBuilderDesc',
    icon: PanelsTopLeft,
    action: { kind: 'navigate', to: '/builder' },
  },
  {
    id: 'poster',
    nameKey: 'creator.toolPoster',
    labelKey: 'creator.labelBrand',
    descriptionKey: 'creator.toolPosterDesc',
    icon: Megaphone,
    action: { kind: 'assistant', preset: 'poster' },
  },
  {
    id: 'skills',
    nameKey: 'creator.toolSkills',
    labelKey: 'creator.navAgents',
    descriptionKey: 'creator.toolSkillsDesc',
    icon: Blocks,
    action: { kind: 'assistant', preset: 'skills' },
  },
  {
    id: 'edit',
    nameKey: 'creator.toolImageEdit',
    labelKey: 'creator.navImage',
    descriptionKey: 'creator.toolImageEditDesc',
    icon: Wand2,
    action: { kind: 'assistant', preset: 'edit' },
  },
  {
    id: 'song',
    nameKey: 'creator.toolSongStudio',
    labelKey: 'creator.navAudio',
    descriptionKey: 'creator.toolSongStudioDesc',
    icon: Music2,
    action: { kind: 'assistant', preset: 'song' },
  },
  {
    id: 'voice',
    nameKey: 'creator.toolVoiceAssistant',
    labelKey: 'creator.navAudio',
    descriptionKey: 'creator.toolVoiceAssistantDesc',
    icon: Mic2,
    action: { kind: 'assistant', preset: 'voice' },
  },
  {
    id: 'chat',
    nameKey: 'creator.toolCreativeChat',
    labelKey: 'creator.navAgents',
    descriptionKey: 'creator.toolCreativeChatDesc',
    icon: Bot,
    action: { kind: 'assistant', preset: 'chat' },
  },
  {
    id: 'flow',
    nameKey: 'creator.toolFlow',
    labelKey: 'creator.navStudio',
    descriptionKey: 'creator.toolFlowDesc',
    icon: Workflow,
    isNew: true,
    action: { kind: 'navigate', to: '/creator/flow' },
  },
];

/**
 * The logo in the top-left corner opens every page link the header used to
 * line up, so the bar itself only carries the logo, the balance and Create.
 */
function CreatorLogoMenu({ active, onPick, onPricing, onEditor, onHome }: {
  active: typeof navItems[number];
  onPick: (item: typeof navItems[number]) => void;
  onPricing: () => void;
  onEditor: () => void;
  onHome: () => void;
}) {
  const { t } = useTranslation();
  const _copy = _useCopy().t;
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => { if (!rootRef.current?.contains(e.target as Node)) setOpen(false); };
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('pointerdown', away);
    document.addEventListener('keydown', esc);
    return () => { document.removeEventListener('pointerdown', away); document.removeEventListener('keydown', esc); };
  }, [open]);
  const row = 'flex w-full items-center gap-3 rounded-[10px] px-3 py-2.5 text-left text-[14px] font-medium transition-colors';
  const pick = (fn: () => void) => () => { setOpen(false); fn(); };
  return (
    <div ref={rootRef} className="relative shrink-0">
      <button
        type="button"
        onClick={() => setOpen(v => !v)}
        aria-expanded={open}
        aria-haspopup="menu"
        aria-label={_copy('copy.b40b3713b43d', { defaultValue: 'Open menu' })}
        className="flex h-10 items-center gap-1.5 rounded-[10px] border border-white/10 bg-white/[0.07] px-2.5 hover:bg-white/[0.11]"
      >
        <span
          className="h-5 w-5"
          style={{
            backgroundColor: 'currentColor',
            maskImage: `url(${dehubIcon})`, WebkitMaskImage: `url(${dehubIcon})`,
            maskSize: 'contain', WebkitMaskSize: 'contain',
            maskRepeat: 'no-repeat', WebkitMaskRepeat: 'no-repeat',
            maskPosition: 'center', WebkitMaskPosition: 'center',
          }}
        />
        <ChevronDown className={cn('h-3.5 w-3.5 text-white/60 transition-transform', open && 'rotate-180')} />
      </button>
      {open && (
        <div role="menu" data-creator-logo-menu className="absolute left-0 top-full z-[80] mt-2 max-h-[calc(100dvh-88px)] w-[272px] overflow-y-auto rounded-2xl border border-white/10 bg-[#121316]/[0.98] p-1.5 text-white shadow-[0_24px_60px_rgba(0,0,0,0.45)] backdrop-blur-xl">
          {navItems.map((item, index) => {
            const Icon = MENU_ICONS[item];
            const on = active === item;
            return (
              <div key={item}>
                {index === 5 && <div className="mx-3 my-1.5 h-px bg-white/[0.08]" />}
                <button type="button" role="menuitem" aria-current={on ? 'page' : undefined} onClick={pick(() => onPick(item))} className={cn(row, on ? 'bg-white/[0.09] text-white' : 'text-white/85 hover:bg-white/[0.05]')}>
                  <span aria-hidden="true" className="flex shrink-0"><Icon className="h-[18px] w-[18px] opacity-90" /></span>
                  <span className="min-w-0 flex-1 truncate">{t(NAV_KEYS[item])}</span>
                  <ChevronRight className="h-4 w-4 shrink-0 opacity-40" aria-hidden="true" />
                </button>
              </div>
            );
          })}
          <div className="mx-3 my-1.5 h-px bg-white/[0.08]" />
          <button type="button" role="menuitem" onClick={pick(onPricing)} className={cn(row, 'text-white/85 hover:bg-white/[0.05]')}>
            <Tag className="h-[18px] w-[18px] shrink-0 opacity-90" aria-hidden="true" />
            <span className="min-w-0 flex-1 truncate">{t('creator.pricing')}</span>
            <span className="shrink-0 rounded-lg bg-white/10 px-2 py-1 text-[11px] font-semibold leading-none">{t('creator.thirtyOff')}</span>
            <ChevronRight className="h-4 w-4 shrink-0 opacity-40" aria-hidden="true" />
          </button>
          <button type="button" role="menuitem" onClick={pick(onEditor)} className={cn(row, 'text-white/85 hover:bg-white/[0.05]')}>
            <PenTool className="h-[18px] w-[18px] shrink-0 opacity-90" aria-hidden="true" />
            <span className="min-w-0 flex-1 truncate">{t('creator.editor')}</span>
            <ChevronRight className="h-4 w-4 shrink-0 opacity-40" aria-hidden="true" />
          </button>
          <button type="button" role="menuitem" onClick={pick(onHome)} className={cn(row, 'text-white/85 hover:bg-white/[0.05]')}>
            <Smartphone className="h-[18px] w-[18px] shrink-0 opacity-90" aria-hidden="true" />
            <span className="min-w-0 flex-1 truncate">{t('creator.openApp')}</span>
            <ArrowUpRight className="h-4 w-4 shrink-0 opacity-50" aria-hidden="true" />
          </button>
        </div>
      )}
    </div>
  );
}

export default function CreatorPage() {
  const { theme } = useAppTheme();
  const rail = useIsDesktopViewport() && theme === 'scroller';
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { isAuthenticated, openLoginModal, walletAddress } = useAuth();
  const { active: activeMarketingDraft, prepare: prepareMarketingDraft, leave: leaveMarketingDraft } = useMarketingHandoff(walletAddress);
  const { pathname, search } = useLocation();
  const [section, setSection] = useState<Section>(() => sectionFrom(search));
  const tabsRef = useRef<HTMLDivElement>(null);
  // This page stays mounted behind the editor, whose address has no tab.
  useEffect(() => { if (pathname === '/creator') setSection(sectionFrom(search)); }, [pathname, search]);
  const openSection = useCallback((next: Section, reveal = false) => {
    const params = new URLSearchParams(window.location.search);
    if (next === 'explore') params.delete('tab'); else params.set('tab', next);
    const query = params.toString();
    setSection(next);
    navigate({ pathname: '/creator', search: query ? `?${query}` : '' }, { replace: true, preventScrollReset: true });
    if (reveal) requestAnimationFrame(() => tabsRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }));
  }, [navigate]);
  const [activeNav, setActiveNav] = useState<typeof navItems[number]>('Explore');
  /**
   * The studio composer parks directly under this header once it scrolls past,
   * so it needs the header's live height, and a hard-coded offset would leave
   * a gap or a clipped bar.
   */
  const headerRef = useRef<HTMLDivElement>(null);
  const [headerHeight, setHeaderHeight] = useState(60);

  const openEditor = useCallback(() => navigate('/editor'), [navigate]);
  const [composerParked, setComposerParked] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => {
    let previous = false;
    const onScroll = () => {
      const next = window.scrollY > 8;
      if (previous === next) return;
      previous = next;
      setScrolled(next);
    };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);
  useEffect(() => {
    const el = headerRef.current;
    if (!el) return;
    const measure = () => setHeaderHeight(el.getBoundingClientRect().height);
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // The open tab stays in view on phones, where the row is wider than the screen.
  useEffect(() => {
    const tab = document.querySelector<HTMLElement>('[data-creator-page] [data-glow-tabs] [aria-selected="true"]');
    const row = tab?.parentElement;
    if (tab && row) row.scrollTo({ left: tab.offsetLeft - (row.clientWidth - tab.offsetWidth) / 2 });
  }, [section]);

  // Plans sell on the browsing tabs, not under your own work.
  const showPlans = section === 'explore' || section === 'tools';

  const runAction = (action: ToolAction) => {
    if (action.kind === 'navigate') {
      const url = action.to;
      if (url.startsWith('http://') || url.startsWith('https://')) {
        window.open(url, '_blank', 'noopener,noreferrer');
      } else {
        navigate(url);
      }
      return;
    }

    navigate(`/app/assistant#preset=${action.preset}`);
  };

  const pickNavigation = (item: typeof navItems[number]) => {
    setActiveNav(item);
    if (item === 'Image' || item === 'Video' || item === 'Audio') {
      window.dispatchEvent(new CustomEvent('creator:mode', { detail: item.toLowerCase() }));
    } else if (item === 'Explore') {
      openSection('explore');
      document.querySelector('[data-creator-composer]')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    } else if (item === 'Apps') navigate('/builder');
    else if (item === 'Agents') navigate('/app/agents');
    else openSection(item === 'Characters' ? 'characters' : item === 'Marketing' ? 'campaigns' : 'tools', true);
  };

  const goPricing = () => {
    if (!showPlans) openSection('explore');
    // Next frame: the plans are hidden on the personal tabs until Explore opens.
    requestAnimationFrame(() => document.querySelector('[data-creator-pricing]')?.scrollIntoView({ behavior: 'smooth', block: 'start' }));
  };
  const logoMenu = (
    <CreatorLogoMenu
      active={activeNav}
      onPick={pickNavigation}
      onPricing={goPricing}
      onEditor={() => navigate('/editor')}
      onHome={() => navigate('/app')}
    />
  );

  return (
    <>
      {/* Page metadata lives in CreatorEditorHost: /creator and /editor stay
          co-mounted, so a Helmet here would keep applying while this page is
          hidden and would overwrite the editor's title. */}
      {/* overflow-x-CLIP, not hidden. `hidden` on one axis computes the other
          from `visible` to `auto`, which quietly made this element a scroll
          container — one that never scrolls, because the page scrolls on
          `body`. Every `position: sticky` inside then had no scrollport to
          react to and simply rode the content off the top of the screen, the
          header included. `clip` contains the same horizontal overflow while
          leaving overflow-y `visible`, so sticky resolves against `body`. */}
      {/* relative z-[1]: the theme canvases (Hazy, Cosmic, ...) are fixed
          layers at z-0, so a static <main> painted UNDER them and every
          unpositioned heading and label vanished, leaving big empty gaps.
          data-glass-page lets the canvas through on those themes. */}
      {rail && <Suspense fallback={null}><ScrollerRail onCreate={() => navigate('/app/upload')} /></Suspense>}
      <main data-creator-page data-scroller-beside={rail || undefined} data-glass-page className="relative z-[1] min-h-screen overflow-x-clip text-white" style={{ backgroundColor: '#090a0b' }}>
        <h1 className="sr-only">{t('creator.srHeading')}</h1>

        {/* Scrolled: the bar turns solid. Once the composer scrolls
            away it hides, and the composer floats as one dark island that
            carries this same logo menu. */}
        <div
          ref={headerRef}
          className={cn('sticky top-0 z-50 transition-[transform,opacity] duration-200', composerParked && 'pointer-events-none -translate-y-full opacity-0')}
          aria-hidden={composerParked || undefined}
        >
          <header
            data-clear-top-bar={scrolled ? undefined : ''}
            className={cn('px-3 py-3 sm:px-4 transition-colors duration-200', scrolled && 'border-b border-white/[0.08] shadow-[0_10px_30px_rgba(0,0,0,0.5)]')}
            style={{ backgroundColor: scrolled ? 'var(--creator-header-bg, #0b0c0d)' : 'transparent' }}
          >
            <div className="flex items-center gap-3">
              {logoMenu}
              <div className="min-w-0 flex-1" />

              {isAuthenticated && (
                // Subscription tokens: the balance AI generation here is paid from.
                <SubscriptionCreditsPill />
              )}
              <div className="flex items-center gap-2">
                {/* Signed-in people get here from the app, so no "My account" /
                    "Open app" buttons; the logo still goes back to /app. */}
                {!isAuthenticated && (
                  <>
                    <button
                      type="button"
                      onClick={() => openLoginModal()}
                      className="h-10 rounded-[10px] bg-white/10 px-4 text-sm font-semibold text-white hover:bg-white/15"
                    >
                      {t('creator.login')}
                    </button>
                    <button
                      type="button"
                      onClick={() => openLoginModal()}
                      className="hidden h-10 rounded-[10px] px-4 text-sm font-bold text-black hover:brightness-95 sm:block"
                      style={planKey(theme)}
                    >
                      {t('creator.signUp')}
                    </button>
                  </>
                )}
              </div>
            </div>
          </header>
        </div>

        {/* The hero's wall of community work sits behind the studio's headline and composer. */}
        <CreatorHeroWall />
        <CreatorStudio onOpenEditor={openEditor} stickyTop={headerHeight} onParkedChange={setComposerParked} compactLead={logoMenu} compactTrail={isAuthenticated ? <SubscriptionCreditsPill /> : null} generationDraft={activeMarketingDraft?.draft}
          snapshotScope={activeMarketingDraft ? `campaign:${activeMarketingDraft.id}` : 'main'} generationDraftId={activeMarketingDraft?.id}
          section={section}
          sectionTabs={<>
            {activeMarketingDraft && <div className="mt-3"><KitButton variant="quiet" onClick={() => { leaveMarketingDraft(); openSection('campaigns'); }}>{t('creator.marketing.return')}</KitButton></div>}
            <div ref={tabsRef} className="scroll-mt-20 pb-3 pt-6">
              <GlowTabs label={t('commandCentre.creator')} value={section} onChange={(id) => openSection(id)} tabs={SECTIONS.map(({ id, labelKey }) => ({ id, label: t(labelKey) }))} />
            </div>
            {section === 'explore' && <MediumDoors />}
          </>}
        />

        {section === 'explore' && <>
          <div className="relative mx-auto max-w-[1072px]" style={{ contentVisibility: 'auto', containIntrinsicSize: 'auto 520px' }}>
            <GenerationMosaic preview />
          </div>
          <section className={COLUMN}><ModelMarquee /></section>
        </>}

        {section === 'characters' && <section className={COLUMN}>
          <CharactersLibrary onUse={(character) => window.dispatchEvent(new CustomEvent('creator:character', { detail: character }))} />
        </section>}

        {section === 'campaigns' && <section className={COLUMN}>
          <MarketingWorkspace onPrepare={(draft) => {
            prepareMarketingDraft(draft);
            document.querySelector('[data-creator-composer]')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
          }} />
        </section>}

        {section === 'tools' && <section className={cn(COLUMN, 'space-y-2.5 lg:space-y-3')}>
          <CreatorBento />
          <div className="grid grid-cols-2 gap-2.5 lg:grid-cols-4 lg:gap-3">
            {tools.map((tool) => {
              const Icon = tool.icon;
              return (
                <button key={tool.id} type="button" data-cr-tile onClick={() => runAction(tool.action)}>
                  <span className="flex w-full items-center justify-between gap-2">
                    <Icon className="h-5 w-5 shrink-0" />
                    {tool.isNew && <span data-cr-badge>{t('follow.new')}</span>}
                  </span>
                  <span>
                    <span data-cr-tile-title>{t(tool.nameKey)}</span>
                    <span data-cr-tile-copy>{t(tool.descriptionKey)}</span>
                  </span>
                </button>
              );
            })}
            <Link data-cr-tile to="/creator/learn">
              <GraduationCap className="h-5 w-5" />
              <span>
                <span data-cr-tile-title>{t('creator.learn.title')}</span>
                <span data-cr-tile-copy>{t('creator.learn.intro')}</span>
              </span>
            </Link>
          </div>
        </section>}

        <div id="pricing" data-creator-pricing hidden={!showPlans} className="scroll-mt-28" style={{ contentVisibility: 'auto', containIntrinsicSize: 'auto 600px' }}>
          <PricingSection />
        </div>
      </main>
    </>
  );
}
