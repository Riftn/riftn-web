import { useMemo, useSyncExternalStore } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import Languages from '@/components/ui/cut-icons/language';
import Close from '@/components/ui/cut-icons/close';
import { SUPPORTED_LANGUAGES } from '@/i18n';
import { useUserLanguage } from '@/hooks/use-user-language';
import { SettingsRow } from '@/components/app/settings/SettingsRow';
import { SettingDrawerSelect } from '@/components/app/settings/SettingDrawerSelect';
import {
  addReadLanguage,
  baseLanguage,
  getReadLanguages,
  MAX_READ_LANGUAGES,
  removeReadLanguage,
  subscribeReadLanguages,
} from '@/lib/read-languages';

/**
 * "Languages I read": up to five languages auto-translate leaves as written,
 * in posts, comments and chats. Translate stays on each line for the odd time
 * a translation is wanted.
 */
export function ReadLanguagesSetting() {
  const { t } = useTranslation();
  const { language } = useUserLanguage();
  const chosen = useSyncExternalStore(subscribeReadLanguages, getReadLanguages);
  const full = chosen.length >= MAX_READ_LANGUAGES;

  const byCode = useMemo(() => new Map(SUPPORTED_LANGUAGES.map((l) => [baseLanguage(l.code), l])), []);
  const options = useMemo(
    () => SUPPORTED_LANGUAGES
      .filter((l) => baseLanguage(l.code) !== baseLanguage(language) && !chosen.some((c) => baseLanguage(c) === baseLanguage(l.code)))
      .map((l) => ({ value: l.code, label: l.nativeName, description: l.name })),
    [language, chosen],
  );

  const add = (code: string) => {
    if (!addReadLanguage(code) && full) {
      toast.error(t('readLanguages.full', 'You can pick up to 5 languages. Remove one in Settings > Language.'));
    }
  };

  return (
    <div data-setting-anchor="read-languages" data-read-languages className="space-y-3">
      <SettingsRow
        icon={<Languages />}
        title={t('readLanguages.title', 'Languages I read')}
        description={t('readLanguages.desc', 'Posts, comments and chats in these stay as written. Up to 5.')}
        action={full ? undefined : (
          <SettingDrawerSelect
            value=""
            onValueChange={add}
            title={t('readLanguages.addTitle', 'Add a language you read')}
            searchable
            options={options}
            placeholder={t('readLanguages.add', 'Add')}
          />
        )}
      />
      {chosen.length > 0 && (
        <div className="flex flex-wrap gap-2 ps-8">
          {chosen.map((code) => {
            const lang = byCode.get(baseLanguage(code));
            const name = lang?.nativeName ?? code.toUpperCase();
            return (
              <span
                key={code}
                className="inline-flex h-8 items-center gap-1 rounded-lg border border-zinc-700 bg-zinc-800 ps-3 pe-1 text-sm font-medium text-white"
              >
                {name}
                <button
                  type="button"
                  onClick={() => removeReadLanguage(code)}
                  aria-label={t('readLanguages.remove', 'Remove {{name}}', { name })}
                  className="flex size-6 items-center justify-center rounded-md text-zinc-400 transition-colors hover:bg-white/10 hover:text-white"
                >
                  <Close className="size-3.5" />
                </button>
              </span>
            );
          })}
        </div>
      )}
    </div>
  );
}
