import i18n from 'i18next';

export function withArticle(name: string): string {
  const language = i18n.language;
  if (language && !language.startsWith('en')) return name;
  return `${/^[aeiou]/i.test(name) ? 'an' : 'a'} ${name}`;
}
