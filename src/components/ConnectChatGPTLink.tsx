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
    <details className="mt-3" data-chatgpt-manual>
      <summary className="cursor-pointer py-2 text-sm font-semibold">{t('connectGuide.chatgptFallback', { defaultValue: "ChatGPT can't load it? Add Riftn yourself" })}</summary>
      <code className="mt-3 block select-all break-all font-mono text-sm">{MCP_URL}</code>
      <ol className="mt-3 list-inside list-decimal space-y-2 text-sm text-white/80">
        {/* By position: words still loading are all blank, and equal keys left empty steps behind. */}
        {steps.map((step, index) => <li key={index}>{step}</li>)}
      </ol>
    </details>
  );
}
