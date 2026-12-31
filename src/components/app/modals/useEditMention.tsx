import { useEffect } from 'react';
import { UserMentionDropdown, type MentionUser } from '@/components/app/mentions';
import { useMention } from '@/hooks/use-mention';

export function useEditMention(
  inputRef: React.RefObject<HTMLInputElement | HTMLTextAreaElement | null>,
  setText: (text: string) => void,
  open: boolean,
  onPick?: (user: MentionUser) => void,
) {
  const mention = useMention({
    inputRef,
    onMentionInsert: (user, text) => { setText(text); onPick?.(user); },
  });
  const { handleClose } = mention;
  useEffect(() => {
    if (!open) handleClose();
  }, [open, handleClose]);

  function onChange(event: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) {
    const { value, selectionStart } = event.currentTarget;
    setText(value);
    mention.handleInput(value, selectionStart ?? value.length);
  }

  function onKeyDown(event: React.KeyboardEvent) {
    if (event.nativeEvent.isComposing || !mention.handleKeyDown(event)) return false;
    if (event.key === 'Enter' || event.key === 'Tab') {
      event.preventDefault();
      const user = (window as Window & { __mentionResults?: MentionUser[] }).__mentionResults?.[mention.selectedIndex];
      if (user) mention.handleSelect(user);
    }
    return true;
  }

  const picker = open && mention.isOpen && (
    <UserMentionDropdown
      query={mention.query}
      includeLinks={false}
      isOpen={mention.isOpen}
      position={mention.position}
      selectedIndex={mention.selectedIndex}
      onSelectedIndexChange={mention.setSelectedIndex}
      onSelect={mention.handleSelect}
      onClose={handleClose}
    />
  );
  return { onChange, onKeyDown, picker, isOpen: open && mention.isOpen };
}
