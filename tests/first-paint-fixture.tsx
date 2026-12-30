import { useState } from 'react';
import { useAppTheme } from '@/contexts/ThemeContext';
import { ChatHoldSheet } from '@/components/app/chat/ChatHoldSheet';
import Reply from '@/components/ui/cut-icons/reply';
import Quote from '@/components/ui/cut-icons/quote';
import Link from '@/components/ui/cut-icons/link';
import Languages from '@/components/ui/cut-icons/language';
import Flag from '@/components/ui/cut-icons/report';

// For the hosted browser film only. No accounts, writes or actions on real comments.
export default function PaintFixture() {
  const { setTheme, themeChoice } = useAppTheme();
  const params = new URLSearchParams(location.search);
  const [mode, setMode] = useState('');
  const close = () => setMode('');
  return <>
    <div hidden data-paint-ready={themeChoice}>
      <button id="pick-look" onClick={() => setTheme(params.get('paintCase') || 'system')} />
      <button id="compact" onClick={() => setMode('compact')} />
      <button id="expanded" onClick={() => setMode('expanded')} />
    </div>
    {mode && <ChatHoldSheet key={mode} open onOpenChange={close}
      preview={{ sender: 'Sam', text: 'Agreed' }}
      showAllActions={mode === 'expanded'}
      quickReactions={['❤️', '🔥', '😂', '🙏', '🥹', '👎']} allowMore={false} onReact={close}
      actions={[
        { key: 'reply', icon: <Reply />, label: 'Reply', prime: true, onSelect: close },
        { key: 'copy', icon: <Quote />, label: 'Copy', onSelect: close },
        { key: 'translate', icon: <Languages />, label: 'Translate', onSelect: close },
        { key: 'link', icon: <Link />, label: 'Link', onSelect: close },
        { key: 'report', icon: <Flag />, label: 'Report', onSelect: close },
      ]} />}
  </>;
}
