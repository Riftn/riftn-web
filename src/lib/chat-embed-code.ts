import type { TFunction } from 'i18next';
import { toast } from 'sonner';

export function chatEmbedCode(slug?: string): string {
  const path = slug ? `/chat/embed/${encodeURIComponent(slug)}` : '/chat/embed';
  return `<iframe src="https://riftn.com${path}" title="Riftn Chat" width="480" height="560" style="max-width: 100%; border: 0" loading="lazy" sandbox="allow-scripts allow-popups allow-popups-to-escape-sandbox"></iframe><p class="riftn-embed-link" style="margin: 4px 0 0; font: 13px/1.4 system-ui, sans-serif"><a href="https://riftn.com/chat" target="_blank" rel="noopener">Chat on Riftn</a></p>`;
}

export async function copyChatEmbedCode(t: TFunction, slug?: string): Promise<void> {
  try {
    await navigator.clipboard.writeText(chatEmbedCode(slug));
    toast.success(t('postOptions.embedCodeCopied'));
  } catch {
    toast.error(t('postOptions.copyFailed'));
  }
}
