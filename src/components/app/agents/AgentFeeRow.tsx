import { useTranslation } from 'react-i18next';
import { feeTokens, type AgentFeeOverview, type AgentFeeState } from '@/lib/agent-fees';
import { cn } from '@/lib/utils';
import { paidUntilText } from './AgentFeeSheet';

/** One line under each agent: running until a date, or paused with a Start button. */
export default function AgentFeeRow({
  agent,
  overview,
  onOpen,
}: {
  agent: AgentFeeState;
  overview: AgentFeeOverview;
  onOpen: () => void;
}) {
  const { t, i18n } = useTranslation();
  const running = agent.active;
  return (
    <div data-agent-fee-row className="mb-3 flex items-center justify-between gap-3 border-y border-white/10 py-2.5">
      <div className="flex min-w-0 items-center gap-2">
        <span aria-hidden className={cn('h-2 w-2 shrink-0 rounded-full', running ? 'bg-emerald-400' : 'bg-amber-400')} />
        <span className="min-w-0 truncate text-[13px] text-white/85">
          {running && agent.paidUntil
            ? t('agents.fee.running', { defaultValue: 'Running · paid until {{date}}', date: paidUntilText(agent.paidUntil, i18n.language) })
            : agent.renewError
              ? t('agents.fee.renewFailed', { defaultValue: 'Paused · renewal needs more tokens' })
              : t('agents.fee.paused', { defaultValue: 'Paused · {{amount}} tokens a month', amount: feeTokens(overview.price.tokens) })}
        </span>
      </div>
      <button
        type="button"
        onClick={onOpen}
        data-kit-button={running ? 'quiet' : 'primary'}
        className="shrink-0"
      >
        {running ? t('agents.fee.renew', { defaultValue: 'Renew' }) : t('agents.fee.start', { defaultValue: 'Start' })}
      </button>
    </div>
  );
}
