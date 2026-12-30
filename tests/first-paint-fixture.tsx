import { useState } from 'react';
import { useAppTheme } from '@/contexts/ThemeContext';
import { ChatHoldSheet } from '@/components/app/chat/ChatHoldSheet';
import Reply from '@/components/ui/cut-icons/reply';
import Quote from '@/components/ui/cut-icons/quote';
import Link from '@/components/ui/cut-icons/link';
import Languages from '@/components/ui/cut-icons/language';
import Flag from '@/components/ui/cut-icons/report';
import { ShareToDmModal } from '@/components/app/modals/ShareToDmModal';
import { RepostShareSheet } from '@/components/app/post-stage/RepostShareSheet';
import { SavedMessageLine } from '@/components/app/chat/SavedMessageLine';
import { NotificationBell } from '@/components/app/navigation/NotificationBell';
import { MessagesNavGlyph } from '@/components/app/navigation/MessagesNavGlyph';

const sampleUrl = 'https://riftn.com/arcade/street-slayer?view=match&section=leaderboards&source=shared-link-from-a-long-message';
const message = {
  self: true,
  messageId: '0123456789abcdef01234567',
  message: { createdAt: Date.now(), author: 'me', content: 'Try this one next.\nhttps://riftn.com/arcade/street-slayer' },
} as React.ComponentProps<typeof SavedMessageLine>['item'];

// For the hosted browser film only. No accounts, writes or actions on real comments.
export default function PaintFixture() {
  const { setTheme, themeChoice } = useAppTheme();
  const params = new URLSearchParams(location.search);
  const [mode, setMode] = useState('');
  const close = () => setMode('');
  return <>
    <div hidden data-paint-ready={themeChoice}>
      {['share', 'incoming', 'saved', 'unread', 'reset'].map(id =>
        <button key={id} id={'case-' + id} onClick={() => setMode(id === 'reset' ? '' : id)} />)}
      <button id="pick-look" onClick={() => setTheme(params.get('paintCase') || 'system')} />
      <button id="compact" onClick={() => setMode('compact')} />
      <button id="expanded" onClick={() => setMode('expanded')} />
    </div>
    {(mode === 'saved' || mode === 'unread') && <div data-saved-fixture
      style={{ position: 'fixed', inset: '18% 0 auto', margin: 'auto', maxWidth: 480, padding: 16, zIndex: 300, background: 'hsl(var(--background))' }}>
      <div style={{ display: 'flex', justifyContent: 'center', gap: 48, padding: 16 }}>
        <MessagesNavGlyph unread={mode === 'unread' ? 1 : 0} />
        <NotificationBell unread={mode === 'unread' ? 1 : 0} />
      </div>
      <SavedMessageLine item={message} onOpen={close} onMove={close} onPin={close} onRemove={close} />
    </div>}
    {mode === 'share' && <RepostShareSheet open onOpenChange={close} isReposted={false} onRepost={close}
      onUndoRepost={close} onQuote={close} shareUrl={sampleUrl} onCopyLink={close} onScreenshot={close}
      quoteCount={0} repostCount={0} onViewQuotes={close} onViewReposts={close} />}
    {mode === 'incoming' && <ShareToDmModal open onOpenChange={close} incoming={{ text: sampleUrl, files: [] }} onPick={close} />}
    {(mode === 'compact' || mode === 'expanded') && <ChatHoldSheet key={mode} open onOpenChange={close}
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
