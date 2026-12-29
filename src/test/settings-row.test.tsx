import { fireEvent, render, screen } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { SettingsFold, SettingsGroup, SettingsRow } from '@/components/app/settings/SettingsRow';

vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string) => key }) }));

it('keeps the explanation behind the i button', async () => {
  render(<SettingsRow icon={null} title="Local time" info={<p>Shows your time to people.</p>} />);
  expect(screen.queryByText('Shows your time to people.')).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'settings.moreInfo: Local time' }));
  expect(await screen.findByText('Shows your time to people.')).toBeInTheDocument();
});

it('opens the explanation without opening the row it sits on', async () => {
  render(
    <SettingsGroup title="Live">
      <SettingsFold icon={null} title="Stream key" info={<p>Paste it once.</p>}><p>secret field</p></SettingsFold>
    </SettingsGroup>,
  );
  fireEvent.click(screen.getByRole('button', { name: 'settings.moreInfo: Stream key' }));
  expect(await screen.findByText('Paste it once.')).toBeInTheDocument();
  expect(screen.queryByText('secret field')).toBeNull();
});

it('opens and closes a fold from its row', () => {
  render(<SettingsFold icon={null} title="Stream key" info={<p>Paste it once.</p>}><p>secret field</p></SettingsFold>);
  const row = screen.getByRole('button', { name: 'Stream key' });
  expect(row).toHaveAttribute('aria-expanded', 'false');
  fireEvent.click(row);
  expect(screen.getByText('secret field')).toBeInTheDocument();
  expect(row).toHaveAttribute('aria-expanded', 'true');
  fireEvent.click(row);
  expect(screen.queryByText('secret field')).toBeNull();
});

it('names a switch by its row title', () => {
  render(<SettingsRow icon={null} title="Local time" htmlFor="x" info={<p>i</p>} action={<input id="x" type="checkbox" />} />);
  expect(screen.getByLabelText('Local time')).toHaveAttribute('id', 'x');
});

it('flips the switch from anywhere on its row, but not from the i button', async () => {
  const flip = vi.fn();
  render(<SettingsRow icon={null} title="Local time" htmlFor="x" info={<p>Shows your time.</p>} action={<input id="x" type="checkbox" onChange={flip} />} />);
  fireEvent.click(screen.getByText('Local time'));
  expect(flip).toHaveBeenCalledTimes(1);
  fireEvent.click(document.querySelector('[data-settings-row]')!);
  expect(flip).toHaveBeenCalledTimes(2);
  fireEvent.click(screen.getByRole('button', { name: 'settings.moreInfo: Local time' }));
  expect(await screen.findByText('Shows your time.')).toBeInTheDocument();
  expect(flip).toHaveBeenCalledTimes(2);
});
