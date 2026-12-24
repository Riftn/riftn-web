import { ArrowUpRight } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import openaiLogo from '@/assets/ai-logos/openai.png';
import { MCP_URL } from '@/components/PersonalKeys';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

// The existing Riftn listing. ChatGPT owns installation and starts OAuth.
const CHATGPT_APP_URL =
  'https://chatgpt.com/apps#settings/Connectors?connector=asdk_app_6a4962fb2cdc8191afcda7ca74b6082c';

export default function ConnectChatGPTLink({ className }: { className?: string }) {
  const { t } = useTranslation();

  return (
    <Button asChild className={cn('min-h-11 gap-2 rounded-xl px-4 font-semibold', className)}>
      <a href={CHATGPT_APP_URL} target="_blank" rel="noopener noreferrer">
        <img src={openaiLogo} alt="" className="size-4 object-contain" />
        {t('accountConnect.connectChatGPT', { defaultValue: 'Connect to ChatGPT' })}
        <ArrowUpRight className="size-4" aria-hidden="true" />
      </a>
    </Button>
  );
}

/** Adding Riftn by its address, for accounts where ChatGPT does not open the listing. */
export function ChatGPTManualSteps() {
  const { t } = useTranslation();
  const steps = [
    t('connectGuide.chatgptAdd', { defaultValue: 'In ChatGPT on the web, open Plugins, press + and choose Add custom MCP server.' }),
    t('connectGuide.chatgpt3'),
    t('connectGuide.chatgpt4'),
    t('connectGuide.chatgpt5'),
  ];
  return (
    <div className="mt-5 rounded-2xl border border-white/10 bg-white/[0.03] p-5" data-chatgpt-manual>
      <p className="text-sm font-semibold">{t('connectGuide.chatgptFallback', { defaultValue: "If ChatGPT says it can't load the plugin, add Riftn yourself:" })}</p>
      <code className="mt-3 block select-all break-all font-mono text-sm">{MCP_URL}</code>
      <ol className="mt-3 list-inside list-decimal space-y-2 text-sm text-white/80">
        {/* By position: words still loading are all blank, and equal keys left empty steps behind. */}
        {steps.map((step, index) => <li key={index}>{step}</li>)}
      </ol>
    </div>
  );
}
