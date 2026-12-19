import i18n from 'i18next';

export function activeLocale(): string | undefined {
  const language = i18n.language;
  return !language || language === 'en' ? undefined : language;
}
