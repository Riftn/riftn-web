import type { ReactNode } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { ArrowLeft } from 'lucide-react';
import { GameTokens } from './GameTokens';

/** The top of a game's page: the way back, its name and what belongs to it, on one strip of glass on picture themes. */
export function ArcadeHead({ back = '/arcade', icon, title, line, children }: {
  back?: string;
  icon?: ReactNode;
  title: ReactNode;
  line?: ReactNode;
  children?: ReactNode;
}) {
  const { t } = useTranslation();
  const { pathname, search } = useLocation();
  return (
    <div data-arcade-head data-scene-pane="bar" className="mb-4 flex min-h-[52px] items-center gap-2">
      <Link to={back} aria-label={t('games.back', { defaultValue: 'Back' })}
        className="-ms-2 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-white hover:opacity-70">
        <ArrowLeft className="h-[18px] w-[18px] rtl:rotate-180" />
      </Link>
      {icon}
      <div className="min-w-0 flex-1">
        <h1 className="truncate text-lg font-bold text-white">{title}</h1>
        {line ? <p className="text-xs text-zinc-400">{line}</p> : null}
      </div>
      {children}
      <GameTokens title={typeof title === 'string' ? title : t('nav.arcade')} path={pathname + search} />
    </div>
  );
}
