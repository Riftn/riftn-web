import { useTranslation } from 'react-i18next';
import { PageSection } from '@/components/app/page-kit/PageKit';

export function FeeBreakdown() {
  const { t } = useTranslation();
  const rows = [
    { labelKey: 'launchpad.feeBurn', pct: 40 },
    { labelKey: 'launchpad.feeStakers', pct: 30 },
    { labelKey: 'launchpad.feeCreator', pct: 20 },
    { labelKey: 'launchpad.feePlatform', pct: 10 },
  ];
  return (
    <PageSection title={t('launchpad.feeSplit')} action={<span className="text-xs text-white/60">{t('launchpad.feePerTrade')}</span>}>
      <div className="space-y-2">
        {rows.map(r => (
          <div key={r.labelKey} className="flex items-center gap-3">
            <span className="text-white/70 text-xs w-20">{t(r.labelKey)}</span>
            <div className="flex-1 h-1.5 rounded-full bg-white/5 overflow-hidden">
              <div className="h-full bg-white/60" style={{ width: `${r.pct}%` }} />
            </div>
            <span className="text-white text-xs font-semibold tabular-nums w-8 text-right">{r.pct}%</span>
          </div>
        ))}
      </div>
    </PageSection>
  );
}
