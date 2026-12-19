import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Field, NativeSelect } from '@/components/ui';
import { chooseLanguage, hasTranslations, savedLanguage } from '@/i18n/language';
import { LANGUAGES, isLanguage, type LanguageCode } from '@/i18n/languages';

export function LanguageField() {
  const { t } = useTranslation();
  const saved = savedLanguage();
  const [value, setValue] = useState<LanguageCode | 'auto'>(isLanguage(saved) ? saved : 'auto');
  const options = LANGUAGES.filter((language) => hasTranslations(language.code));
  if (options.length < 2) return null;

  return (
    <Field
      label={t('settings.languageLabel')}
      note={t('settings.languageHint')}
      htmlFor="settings-language"
    >
      <NativeSelect
        id="settings-language"
        value={value}
        onChange={(event) => {
          const next = event.target.value as LanguageCode | 'auto';
          setValue(next);
          void chooseLanguage(next);
        }}
      >
        <option value="auto">{t('settings.languageAuto')}</option>
        {options.map((language) => (
          <option key={language.code} value={language.code} lang={language.code}>
            {language.native}
          </option>
        ))}
      </NativeSelect>
    </Field>
  );
}
