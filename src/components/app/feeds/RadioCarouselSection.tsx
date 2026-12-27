import { lazy } from 'react';
import { useTranslation as useI18n } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import Radio from "@/components/ui/cut-icons/live";
import ChevronRight from "@/components/ui/cut-icons/next";
import { SwipeableCarousel } from '@/components/app/SwipeableCarousel';
import type { RadioStation } from '@/lib/api/radio-browser';

const RadioStationCard = lazy(() => import('@/components/app/radio/RadioStationCard').then((m) => ({ default: m.RadioStationCard })));

export function RadioCarouselSection({ stations, loading }: { stations: RadioStation[]; loading?: boolean }) {
  const navigate = useNavigate();
  const { t } = useI18n();
  if (stations.length === 0 && !loading) return null;

  return (
    <div data-glass-stack className="bg-black/50 backdrop-blur-[24px] backdrop-saturate-[180%] border border-white/[0.12] rounded-xl p-3">
      <div className="flex items-center justify-between mb-3">
        <h3 className="font-bold text-white flex items-center gap-2">
          <Radio className="w-5 h-5" />
          {t('feed.radioStations')}
          <span className="text-zinc-500 font-normal text-sm">(50K)</span>
        </h3>
        <button
          onClick={() => navigate('/app/music?tab=radio')}
          className="text-zinc-400 text-sm hover:text-white flex items-center gap-1"
        >
          {t('feed.seeAll')} <ChevronRight className="w-4 h-4" />
        </button>
      </div>
      <SwipeableCarousel className="flex gap-3 overflow-x-auto scrollbar-hide pr-8">
        {stations.length === 0 && [0, 1, 2].map(seat => (
          <div key={seat} aria-hidden="true" className="flex-shrink-0 w-[280px] h-[92px] sm:h-[104px] rounded-2xl bg-white/5 border border-white/10" />
        ))}
        {stations.slice(0, 10).map((station) => (
          <div key={station.stationuuid} className="flex-shrink-0 w-[280px]">
            <RadioStationCard station={station} />
          </div>
        ))}
      </SwipeableCarousel>
    </div>
  );
}
