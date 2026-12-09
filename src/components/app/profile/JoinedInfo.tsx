/**
 * The joined date on a profile, shown as plain text in the row under the
 * counts, on every profile.
 */
import { useTranslation } from 'react-i18next';

export function JoinedInfo({ date }: { date?: string | null }) {
  const { t } = useTranslation();
  if (!date) return null;
  return (
    <span data-profile-joined className="whitespace-nowrap">
      {t('profile.joined')} {date}
    </span>
  );
}
