import { useLocation, useNavigate } from "react-router-dom";
import { useTranslation } from 'react-i18next';
import { useEffect } from "react";
import { WarningGraphic } from "@/components/ui/warning-graphic";
import { KitButton } from "@/components/app/page-kit/PageKit";
import { SEOHead } from "@/components/SEOHead";
import Home from "@/components/ui/cut-icons/home";

const NotFound = () => {
  const { t } = useTranslation();
  const location = useLocation();
  const navigate = useNavigate();

  useEffect(() => {
    console.error("404 Error: User attempted to access non-existent route:", location.pathname);
  }, [location.pathname]);

  return (
    <>
      <SEOHead title={`${t('notFound.title')} | Riftn`} description={t('notFound.title')} noindex noCanonical />
      <div data-glass-page className="flex min-h-screen w-full items-center justify-center bg-black px-4 py-20">
        <div data-scene-pane="roomy" className="flex w-full max-w-md flex-col items-center text-white">
          <WarningGraphic width={300} height={98} color="currentColor" animationSpeed={1.2} />
          <h1 className="mt-6 text-[72px] font-bold leading-none tracking-tight">404</h1>
          <p className="mb-6 mt-3 text-lg font-semibold text-white/70">{t('notFound.title')}</p>
          <KitButton variant="primary" onClick={() => navigate('/')}>
            <Home className="h-4 w-4" />
            {t('notFound.returnHome')}
          </KitButton>
        </div>
      </div>
    </>
  );
};

export default NotFound;
