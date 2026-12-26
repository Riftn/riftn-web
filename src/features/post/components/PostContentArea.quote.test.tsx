import { createRef, useRef, useState, type ComponentProps } from 'react';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { TooltipProvider } from '@/components/ui/tooltip';
import { PostContentArea } from './PostContentArea';
import { MintPostToggle } from './MintPostToggle';

vi.mock('react-i18next', () => ({ useTranslation: () => ({
  t: (key: string, options?: { defaultValue?: string }) => options?.defaultValue || key,
}) }));
vi.mock('@/contexts/AuthContext', () => ({ useAuth: () => ({ user: null }) }));
vi.mock('@/components/ui/drawer', () => ({ DrawerClose: 'button' }));
vi.mock('@/components/app/TranslatableText', () => ({ createLinkScanRegex: () => /https?:\/\/\S+/g }));
vi.mock('@/components/app/cards/ContentWarningGate', () => ({ CONTENT_WARNING_MAX: 140 }));
vi.mock('@/components/app/mentions', () => ({ UserMentionDropdown: () => null }));
vi.mock('@/components/app/assets/AssetPickerDropdown', () => ({ AssetPickerDropdown: () => null }));
vi.mock('@/hooks/use-mention', () => ({ useMention: () => ({ handleInput: vi.fn() }) }));
vi.mock('@/hooks/use-asset-picker', () => ({ useAssetPicker: () => ({ handleInput: vi.fn() }) }));
vi.mock('@/hooks/use-asset-ref', () => ({ useAssetSearch: () => ({}) }));
vi.mock('./PostSpacingSection', () => ({ usePostSpacing: () => ({}) }));
vi.mock('./ScheduleSheet', () => ({ ScheduleSheet: () => null }));
vi.mock('./DraftsSheet', () => ({ DraftsSheet: () => null }));
vi.mock('./PostSelectionToolbar', () => ({ PostSelectionToolbar: () => null }));
vi.mock('./PollEditor', () => ({ PollEditor: () => null }));
vi.mock('./QuizEditor', () => ({ QuizEditor: () => null }));
vi.mock('./PostMediaPreview', () => ({ PostMediaPreview: () => null }));
vi.mock('./LinkPreviews', () => ({ LinkPreviews: () => null }));

afterEach(cleanup);

it('focuses the quote textbox and scrolls a tall source with it, separately from the close button', () => {
  const setText = vi.fn();
  const props = {
    draftsOpen: false,
    onDraftsOpenChange: vi.fn(),
    text: '', setText, editorRef: createRef<HTMLDivElement>(), media: [], destinations: [],
    liveMode: null, dictation: <button>Dictate</button>, quotedContent: <div style={{ height: 1200 }}>Original</div>,
  } as unknown as ComponentProps<typeof PostContentArea>;
  const { rerender } = render(<TooltipProvider><div data-post-modal><PostContentArea {...props} /></div></TooltipProvider>);
  const editor = screen.getByRole('textbox', { name: 'Add your own words' });
  const scroller = editor.closest('[data-vaul-no-drag]');
  expect(scroller?.contains(screen.getByText('Original'))).toBe(true);
  expect(scroller?.contains(screen.getByRole('button', { name: 'Close' }))).toBe(false);
  const drafts = screen.getByRole('button', { name: 'drafts.title' });
  const schedule = screen.getByRole('button', { name: 'Schedule post' });
  expect(drafts.parentElement).toBe(schedule.parentElement);
  expect(drafts.className).toBe(schedule.className);
  expect(drafts.parentElement?.nextElementSibling).toBe(screen.getByText('Dictate'));
  expect(scroller?.contains(schedule)).toBe(false);
  expect(document.activeElement).toBe(editor);
  editor.textContent = 'My own words';
  fireEvent.input(editor);
  expect(setText).toHaveBeenLastCalledWith('My own words');

  editor.append(document.createElement('br'), 'Second line');
  fireEvent.input(editor);
  expect(setText).toHaveBeenLastCalledWith('My own words\nSecond line');

  editor.replaceChildren(document.createElement('br'));
  fireEvent.input(editor, { inputType: 'deleteContentBackward' });
  expect(setText).toHaveBeenLastCalledWith('');
  expect(editor.matches(':empty')).toBe(true);
  expect(document.activeElement).toBe(editor);

  setText.mockClear();
  rerender(<TooltipProvider><div data-post-modal><PostContentArea {...props} text={'\n'} /></div></TooltipProvider>);
  expect(setText).toHaveBeenCalledWith('');
  expect(editor.matches(':empty')).toBe(true);
});

it('starts a regular post with a compact, naturally growing body and clears it after deletion', () => {
  const setText = vi.fn();
  const props = {
    draftsOpen: false,
    onDraftsOpenChange: vi.fn(),
    text: '', setText, editorRef: createRef<HTMLDivElement>(), media: [], destinations: [], liveMode: null,
  } as unknown as ComponentProps<typeof PostContentArea>;
  render(<TooltipProvider><PostContentArea {...props} /></TooltipProvider>);
  const editor = screen.getByRole('textbox');
  expect(editor).toHaveClass('min-h-[44px]');
  expect(editor.style.height).toBe('');
  expect(editor.style.whiteSpace).toBe('pre-wrap');
  editor.append('First', document.createElement('br'), 'Second', document.createElement('br'), 'Third');
  fireEvent.input(editor);
  expect(setText).toHaveBeenLastCalledWith('First\nSecond\nThird');
  editor.replaceChildren(document.createElement('br'));
  fireEvent.input(editor, { inputType: 'deleteContentBackward' });
  expect(editor.matches(':empty')).toBe(true);
});

it.each(['page', 'drawer', 'drawer label'])('keeps the photo description active when clicking Mint post via the %s', layout => {
  function PhotoPost() {
    const editorRef = useRef<HTMLDivElement>(null);
    const [text, setText] = useState('Draft');
    const [mint, setMint] = useState(false);
    const props = {
      draftsOpen: false, onDraftsOpenChange: vi.fn(), text, setText, editorRef,
      media: [{ type: 'image', preview: 'data:,' }], hasImage: true, destinations: [], liveMode: null,
    } as unknown as ComponentProps<typeof PostContentArea>;
    return (
      <TooltipProvider>
        <PostContentArea {...props} />
        <MintPostToggle page={layout === 'page'} photoEditorRef={editorRef} shouldMint={mint}
          setShouldMint={setMint} mintRequired={false} mintFeeLabel={mint ? 'Fee' : null} />
        <output>{text}</output>
      </TooltipProvider>
    );
  }

  render(<PhotoPost />);
  const editor = screen.getByRole('textbox');
  const toggle = screen.getByRole('switch', { name: /Mint post/ });
  const target = layout === 'drawer label' ? screen.getByText('Mint post') : toggle;
  editor.focus();
  window.getSelection()?.collapse(editor.firstChild, 3);
  // jsdom does not perform the browser's default mousedown focus transfer.
  expect(fireEvent.mouseDown(target, { button: 0 })).toBe(false);
  fireEvent.click(target);
  expect(toggle.getAttribute('aria-checked')).toBe('true');
  expect(document.activeElement).toBe(editor);
  expect(window.getSelection()?.anchorOffset).toBe(3);
  editor.textContent = 'Dra ft';
  fireEvent.input(editor, { data: ' ', inputType: 'insertText' });
  expect(screen.getByRole('status').textContent).toBe('Dra ft');
  toggle.focus();
  expect(fireEvent.mouseDown(toggle)).toBe(true);
  fireEvent.click(toggle);
  expect(toggle.getAttribute('aria-checked')).toBe('false');
  expect(document.activeElement).toBe(toggle);
  expect(editor.textContent).toBe('Dra ft');
});
