import { ArrowUpRight } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { CHATGPT_APP_URL, MCP_URL } from '@/lib/mcp-url';

export default function ConnectChatGPTLink({ className }: { className?: string }) {
  const { t } = useTranslation();

  return (
    <a data-kit-button="primary" className={className} href={CHATGPT_APP_URL} target="_blank" rel="noopener noreferrer">
      {t('accountConnect.connectChatGPT', { defaultValue: 'Connect to ChatGPT' })}
      <ArrowUpRight className="size-4" aria-hidden="true" />
    </a>
  );
}

/** Adding Riftn by its address. Open from the start while ChatGPT has no public listing to press Connect on. */
export function ChatGPTManualSteps() {
  const { t } = useTranslation();
  const steps = [
    t('connectGuide.chatgptAdd', { defaultValue: 'In ChatGPT on the web, open Plugins, press Add and choose Add custom MCP server.' }),
    t('connectGuide.chatgpt3'),
    t('connectGuide.chatgpt4'),
    t('connectGuide.chatgpt5'),
  ];
  return (
    <details open className="mt-3" data-chatgpt-manual>
      <summary className="cursor-pointer py-2 text-sm font-semibold">{t('connectGuide.chatgptFallback', { defaultValue: "ChatGPT can't load it? Add Riftn yourself" })}</summary>
      <code className="mt-3 block select-all break-all font-mono text-sm">{MCP_URL}</code>
      <ol className="mt-3 list-inside list-decimal space-y-2 text-sm text-white/80">
        {/* By position: words still loading are all blank, and equal keys left empty steps behind. */}
        {steps.map((step, index) => <li key={index}>{step}</li>)}
      </ol>
    </details>
  );
}
