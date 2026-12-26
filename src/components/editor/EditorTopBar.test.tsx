import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { useEditorStore } from '@/store/editorStore';
import { __resetDraftCacheForTests } from '@/lib/draft-cache';
import { completeEditorRecovery, readEditorRecovery, writeEditorRecovery } from '@/lib/editor/draftRecovery';
import { listProjects } from '@/lib/editor/projectStore';
import { Autosave } from './Autosave';
import { EditorTopBar } from './EditorTopBar';

vi.mock('@/i18n/copy', () => ({ translateCopy: (_key: string, opts: { defaultValue: string }) => opts.defaultValue }));
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (_key: string, opts: { defaultValue: string }) => opts.defaultValue }) }));
vi.mock('react-router-dom', () => ({ useLocation: () => ({}), useNavigate: () => vi.fn() }));
vi.mock('@/hooks/use-surface-switch', () => ({ useCloseOnSurfaceSwitch: vi.fn(), useSurfaceEpoch: () => 1 }));
vi.mock('@/hooks/use-draft-state', () => ({ useAccountDraftKey: () => 'alice|editor:recovery' }));
vi.mock('./useEditorDraftFocus', () => ({ useEditorDraftFocus: () => ({ props: {} }) }));
vi.mock('@/lib/editor/projectStore', () => ({
  listProjects: vi.fn(), saveProject: vi.fn(), setLastProjectId: vi.fn(),
}));
vi.mock('@/components/ui/popover', async () => {
  const { Root, Trigger, Content } = await import('@radix-ui/react-popover');
  return { Popover: Root, PopoverTrigger: Trigger, PopoverContent: Content };
});
vi.mock('@/components/ui/button', () => ({ Button: 'button' }));
vi.mock('@/components/ui/liquid-glass-bubble-2', () => ({ LiquidGlassBubble2: () => null }));
vi.mock('@/components/app/AppState', () => ({ AppState: () => null }));
vi.mock('./ExportDialog', () => ({ ExportDialog: () => null }));
vi.mock('./CloudProjectsDialog', () => ({ CloudProjectsDialog: () => null }));
vi.mock('./AboutDialog', () => ({ AboutDialog: () => null }));
vi.mock('./PostToDeHub', () => ({ PostToDeHub: () => null }));

const scope = 'alice|editor:recovery';
const current = useEditorStore.getState;
beforeEach(() => {
  localStorage.clear();
  __resetDraftCacheForTests();
  current().newProject();
});
afterEach(cleanup);

it('keeps unsaved changes and undo history when selecting the open project', async () => {
  const saved = { ...current().toSnapshot(), title: 'Saved' };
  current().loadSnapshot(saved);
  vi.mocked(listProjects).mockResolvedValue([saved]);
  render(<><Autosave /><EditorTopBar /></>);
  fireEvent.click(screen.getByText('Projects'));
  const entry = await screen.findByText('Saved');
  act(() => {
    current().addTrack('audio');
    current().setProjectTitle('Still editing');
  });
  const edited = current();
  fireEvent.click(entry);
  expect(current().projectTitle).toBe('Still editing');
  expect(current().tracks).toEqual(edited.tracks);
  expect(current().past).toEqual(edited.past);
  expect(readEditorRecovery(scope, saved.id)?.title).toBe('Still editing');
});

it('opens the latest local changes when another project has a pending save', async () => {
  const saved = { ...current().toSnapshot(), id: 'other', title: 'Saved' };
  vi.mocked(listProjects).mockResolvedValue([saved]);
  render(<><Autosave /><EditorTopBar /></>);
  fireEvent.click(screen.getByText('Projects'));
  const entry = await screen.findByText('Saved');
  writeEditorRecovery(scope, { ...saved, title: 'Pending' });
  fireEvent.click(entry);
  expect(current().projectId).toBe(saved.id);
  expect(current().projectTitle).toBe('Pending');
});

it('keeps a pending edit if its save finishes while the menu is open', async () => {
  const saved = { ...current().toSnapshot(), id: 'other', title: 'Saved' };
  const pending = { ...saved, title: 'Pending' };
  vi.mocked(listProjects).mockResolvedValue([saved]);
  render(<><Autosave /><EditorTopBar /></>);
  writeEditorRecovery(scope, pending);
  fireEvent.click(screen.getByText('Projects'));
  const entry = await screen.findByText('Pending');
  completeEditorRecovery(scope, pending);
  fireEvent.click(entry);
  expect(current().projectTitle).toBe('Pending');
});

it('opens the saved project when only a different account has pending edits', async () => {
  const saved = { ...current().toSnapshot(), id: 'other', title: 'Saved' };
  vi.mocked(listProjects).mockResolvedValue([saved]);
  writeEditorRecovery('bob|editor:recovery', { ...saved, title: 'Private draft' });
  render(<><Autosave /><EditorTopBar /></>);
  fireEvent.click(screen.getByText('Projects'));
  fireEvent.click(await screen.findByText('Saved'));
  expect(current().projectId).toBe(saved.id);
  expect(current().projectTitle).toBe('Saved');
});
