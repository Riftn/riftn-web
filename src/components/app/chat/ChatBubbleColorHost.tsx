import { useEffect, useState } from 'react';
import { BUBBLE_PICKER_EVENT } from '@/lib/chat-bubble-color';
import { ChatBubbleColorDrawer } from './ChatBubbleColorDrawer';

/** The bubble colour picker any message menu can open, wherever the chat is shown. */
export default function ChatBubbleColorHost({ first }: { first: string }) {
  const [chatId, setChatId] = useState(first);
  const [open, setOpen] = useState(true);
  useEffect(() => {
    const show = (e: Event) => {
      const id = (e as CustomEvent<string>).detail;
      if (!id) return;
      setChatId(id);
      setOpen(true);
    };
    window.addEventListener(BUBBLE_PICKER_EVENT, show);
    return () => window.removeEventListener(BUBBLE_PICKER_EVENT, show);
  }, []);
  return <ChatBubbleColorDrawer chatId={chatId} open={open} onOpenChange={setOpen} />;
}
